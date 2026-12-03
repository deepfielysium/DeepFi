// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IERC20 {
    function totalSupply() external view returns (uint256);
    function balanceOf(address account) external view returns (uint256);
    function transfer(address recipient, uint256 amount) external returns (bool);
    function allowance(address owner, address spender) external view returns (uint256);
    function approve(address spender, uint256 amount) external returns (bool);
    function transferFrom(address sender, address recipient, uint256 amount) external returns (bool);
}

/**
 * @title DeepFi MiningContract v2
 * @notice Time-weighted mining for DeepFi on Elysium (chainId 99901).
 *
 * v2 changes vs the deployed v1 (all proven as exploit/bug in v1):
 * 1. PER-TRANCHE LOCKS. Every lock() is its own tranche with its own
 *    ramp/unlock clock. In v1 a top-up reset a single lockStartTime, which
 *    (a) retroactively inflated weight and (b) made all pending epoch claims
 *    evaluate to power 0 — silently forfeited. Tranches fix both: a top-up
 *    never disturbs old tranches, and pending claims stay claimable.
 * 2. SNIPER GUARD. A tranche contributes 0 power until it has been locked
 *    for at least one EPOCH_DURATION. In v1 a whale could lock 20M one second
 *    before epoch settle and capture >99% of the pool via the 5% floor. Now
 *    no tranche can earn power inside the epoch it was created in.
 * 3. Aggregated miners() view keeps the v1 read surface for the frontend:
 *    lockedAmount / originalLock / lockStartTime / unlockedWithdrawn are sums
 *    (lockStartTime is the amount-weighted average, display-only).
 *
 * Kept from v1: balance-delta depositReward accounting, claim pays power at
 * epoch endTime for numerator and denominator (Σ claims ≤ pool), 10%/day
 * unlock after day 21, emergencyExit 10% penalty, swap-and-pop active miner
 * list, keeper 0.1% settlement cut with try/catch carry on the reward token.
 */
contract MiningContractV2 {
    IERC20 public immutable deepfiToken;
    IERC20 public rewardToken;           // wNVDAx — set once via setRewardToken
    address public owner;
    bool public renounced;

    uint256 public constant COMMITMENT_PERIOD = 21 days;
    uint256 public constant EPOCH_DURATION = 1 hours;
    uint256 public constant MAX_WALLET_LOCK = 20_000_000 * 10**18; // 2% of 1B supply
    uint256 public constant EMERGENCY_PENALTY_BPS = 1000; // 10% penalty (1000 / 10000)
    uint256 public constant KEEPER_REWARD_BPS = 10; // 0.1% (10 / 10000)
    uint256 public constant MIN_LOCK = 1_000 * 10**18; // anti-dust: 1,000 DeepFi
    uint256 public constant MAX_TRANCHES = 32; // bounds advanceEpoch/claim gas

    struct Tranche {
        uint256 lockedAmount; // tokens still locked (shrinks on withdraw/exit)
        uint256 original;     // base for the 10%/day unlock schedule
        uint64 startTime;     // ramp + unlock clock, per tranche
        uint256 withdrawn;    // DeepFi already taken out via withdraw()
    }

    struct Miner {
        Tranche[] tranches;
    }

    struct Epoch {
        uint256 nativeRewardPool;
        uint256 deepfiRewardPool;
        uint256 rewardPool;       // wNVDAx
        uint256 totalWeight;      // Σ mining power at endTime (snapshot)
        uint64 endTime;           // timestamp the epoch closed
        bool finalized;
    }

    uint256 public currentEpoch;
    uint256 public currentEpochStartTime;
    uint256 public totalStaked;
    uint256 public totalMinersCount;

    // Current unfinalized pool accumulation
    uint256 public pendingNativePool;
    uint256 public pendingDeepfiPool;
    uint256 public pendingRewardPool;

    mapping(address => Miner) internal _miners;
    mapping(uint256 => Epoch) public epochs;
    mapping(uint256 => mapping(address => bool)) public epochClaimed;
    // Miner weight frozen at settle time — claims read this, never the live
    // tranches, so a later top-up/withdraw cannot rewrite a settled share and
    // rewards stay claimable after a full exit.
    mapping(uint256 => mapping(address => uint256)) public epochWeight;
    address[] public allMiners;                    // active miners only
    mapping(address => uint256) private _indexOf;  // index in allMiners + 1, 0 = not active

    event Locked(address indexed miner, uint256 amount, uint256 timestamp);
    event Withdrawn(address indexed miner, uint256 amount);
    event EmergencyExit(address indexed miner, uint256 returnedAmount, uint256 penaltyAmount);
    event Claimed(address indexed miner, uint256 indexed epoch, uint256 nativeAmount, uint256 deepfiAmount, uint256 rewardAmount);
    event EpochAdvanced(uint256 indexed newEpoch, uint256 nativePool, uint256 deepfiPool, uint256 rewardPool, uint256 totalWeight, address indexed keeper);
    event RevenueDeposited(address indexed sender, uint256 nativeAmount, uint256 deepfiAmount);
    event RewardDeposited(address indexed sender, uint256 amount);
    event RewardTokenSet(address indexed token);
    event OwnershipRenounced(address indexed previousOwner);

    modifier onlyOwner() {
        require(msg.sender == owner, "Only owner");
        _;
    }

    uint256 private _guard = 1;
    modifier nonReentrant() {
        require(_guard == 1, "Reentrant call");
        _guard = 2;
        _;
        _guard = 1;
    }

    constructor(address _deepfiToken) {
        require(_deepfiToken != address(0), "Invalid token address");
        deepfiToken = IERC20(_deepfiToken);
        owner = msg.sender;
        currentEpoch = 1;
        currentEpochStartTime = block.timestamp;
    }

    /// @notice v1-compatible aggregated view: (lockedAmount, originalLock,
    /// lockStartTime, unlockedWithdrawn). lockStartTime is the amount-weighted
    /// average of tranche start times — display only, never used for power.
    function miners(address minerAddr) external view returns (uint256 lockedAmount, uint256 originalLock, uint256 lockStartTime, uint256 unlockedWithdrawn) {
        Miner storage m = _miners[minerAddr];
        uint256 weighted;
        for (uint256 i = 0; i < m.tranches.length; i++) {
            Tranche storage tr = m.tranches[i];
            lockedAmount += tr.lockedAmount;
            originalLock += tr.original;
            unlockedWithdrawn += tr.withdrawn;
            weighted += tr.lockedAmount * tr.startTime;
        }
        lockStartTime = lockedAmount > 0 ? weighted / lockedAmount : 0;
    }

    function trancheCount(address minerAddr) external view returns (uint256) {
        return _miners[minerAddr].tranches.length;
    }

    function trancheOf(address minerAddr, uint256 i) external view returns (uint256 lockedAmount, uint256 original, uint256 startTime, uint256 withdrawn) {
        Tranche storage tr = _miners[minerAddr].tranches[i];
        return (tr.lockedAmount, tr.original, tr.startTime, tr.withdrawn);
    }

    /// @notice One-time wiring of the external reward token (wNVDAx).
    /// The reward token must differ from the lock token — otherwise the reward
    /// pool and users' locked stakes would share one balance and claims could
    /// pay rewards out of other miners' locked funds.
    function setRewardToken(address token) external onlyOwner {
        require(token != address(0), "Invalid reward token");
        require(token != address(deepfiToken), "Reward token cannot be the lock token");
        require(address(rewardToken) == address(0), "Reward token already set");
        rewardToken = IERC20(token);
        emit RewardTokenSet(token);
    }

    receive() external payable {
        pendingNativePool += msg.value;
        emit RevenueDeposited(msg.sender, msg.value, 0);
    }

    function depositRevenue(uint256 deepfiAmount) external payable {
        if (msg.value > 0) {
            pendingNativePool += msg.value;
        }
        if (deepfiAmount > 0) {
            require(deepfiToken.transferFrom(msg.sender, address(this), deepfiAmount), "DeepFi transfer failed");
            pendingDeepfiPool += deepfiAmount;
        }
        emit RevenueDeposited(msg.sender, msg.value, deepfiAmount);
    }

    /// @notice Fund the wNVDAx reward pool. Balance-delta accounting: the pool
    /// is credited with what actually arrived, so fee-on-transfer or rebasing
    /// reward tokens can never make the pool promise more than it holds.
    function depositReward(uint256 amount) external {
        require(address(rewardToken) != address(0), "Reward token not set");
        uint256 before = rewardToken.balanceOf(address(this));
        require(rewardToken.transferFrom(msg.sender, address(this), amount), "Reward transfer failed");
        uint256 received = rewardToken.balanceOf(address(this)) - before;
        require(received > 0, "Nothing received");
        pendingRewardPool += received;
        emit RewardDeposited(msg.sender, received);
    }

    /// @notice Mining power at timestamp `t`: 5% ramp to 100% over 21 days,
    /// summed over tranches. A tranche earns ZERO until it is at least one
    /// epoch old — it can never capture the epoch it was created inside.
    function getMiningPowerAt(address minerAddr, uint256 t) public view returns (uint256 power) {
        Miner storage m = _miners[minerAddr];
        for (uint256 i = 0; i < m.tranches.length; i++) {
            Tranche storage tr = m.tranches[i];
            if (tr.lockedAmount == 0 || t <= tr.startTime) continue;
            uint256 elapsed = t - tr.startTime;
            if (elapsed <= EPOCH_DURATION) continue; // sniper guard: must be strictly older than one epoch
            if (elapsed >= COMMITMENT_PERIOD) {
                power += tr.lockedAmount; // 100% power
            } else {
                uint256 rampBps = 500 + (9500 * elapsed) / COMMITMENT_PERIOD;
                power += (tr.lockedAmount * rampBps) / 10000;
            }
        }
    }

    function getMiningPower(address minerAddr) public view returns (uint256) {
        return getMiningPowerAt(minerAddr, block.timestamp);
    }

    /// @notice DeepFi currently withdrawable: 10% of each tranche's original
    /// per full day after its own 21-day commitment, minus what was withdrawn.
    function unlockedAmount(address minerAddr) public view returns (uint256 total) {
        Miner storage m = _miners[minerAddr];
        for (uint256 i = 0; i < m.tranches.length; i++) {
            Tranche storage tr = m.tranches[i];
            if (tr.lockedAmount == 0 || tr.original == 0) continue;
            uint256 elapsed = block.timestamp - tr.startTime;
            if (elapsed <= COMMITMENT_PERIOD) continue;
            uint256 daysPast = (elapsed - COMMITMENT_PERIOD) / 1 days;
            uint256 unlocked = (tr.original * daysPast * 10) / 100;
            if (unlocked > tr.withdrawn + tr.lockedAmount) {
                unlocked = tr.withdrawn + tr.lockedAmount;
            }
            if (unlocked > tr.withdrawn) {
                total += unlocked - tr.withdrawn;
            }
        }
    }

    /// @dev total mining power at `t` across ACTIVE miners only.
    function computeTotalMiningPowerAt(uint256 t) public view returns (uint256 totalWeight) {
        for (uint256 i = 0; i < allMiners.length; i++) {
            totalWeight += getMiningPowerAt(allMiners[i], t);
        }
    }

    function computeTotalMiningPower() public view returns (uint256) {
        return computeTotalMiningPowerAt(block.timestamp);
    }

    function lock(uint256 amount) external nonReentrant {
        require(amount >= MIN_LOCK, "Below minimum lock");
        Miner storage m = _miners[msg.sender];
        require(m.tranches.length < MAX_TRANCHES, "Tranche limit reached");

        // Credit what actually arrived — a fee-on-transfer token delivers
        // less than `amount`, and crediting the request would make the
        // recorded principal insolvent.
        uint256 before = deepfiToken.balanceOf(address(this));
        require(deepfiToken.transferFrom(msg.sender, address(this), amount), "Transfer failed");
        uint256 received = deepfiToken.balanceOf(address(this)) - before;
        require(received >= MIN_LOCK, "Below minimum lock");

        uint256 curLocked = _totalLocked(m);
        require(curLocked + received <= MAX_WALLET_LOCK, "Exceeds 2% wallet cap (20M DeepFi)");

        m.tranches.push(Tranche({
            lockedAmount: received,
            original: received,
            startTime: uint64(block.timestamp),
            withdrawn: 0
        }));

        totalStaked += received;

        if (_indexOf[msg.sender] == 0) {
            _indexOf[msg.sender] = allMiners.length + 1;
            allMiners.push(msg.sender);
            totalMinersCount++;
        }

        emit Locked(msg.sender, received, block.timestamp);
    }

    /// @notice Withdraw the unlocked part of all tranches: 10%/day after each
    /// tranche's own day-21. Remaining locked keeps its tranche's power.
    function withdraw() external nonReentrant {
        Miner storage m = _miners[msg.sender];
        uint256 amount = unlockedAmount(msg.sender);
        require(amount > 0, "Nothing unlocked yet");

        uint256 remaining = amount;
        for (uint256 i = 0; i < m.tranches.length && remaining > 0; i++) {
            Tranche storage tr = m.tranches[i];
            if (tr.lockedAmount == 0 || tr.original == 0) continue;
            uint256 elapsed = block.timestamp - tr.startTime;
            if (elapsed <= COMMITMENT_PERIOD) continue;
            uint256 daysPast = (elapsed - COMMITMENT_PERIOD) / 1 days;
            uint256 unlocked = (tr.original * daysPast * 10) / 100;
            if (unlocked > tr.withdrawn + tr.lockedAmount) {
                unlocked = tr.withdrawn + tr.lockedAmount;
            }
            if (unlocked <= tr.withdrawn) continue;
            uint256 take = unlocked - tr.withdrawn;
            if (take > remaining) take = remaining;
            tr.lockedAmount -= take;
            tr.withdrawn += take;
            remaining -= take;
        }
        totalStaked -= amount;

        if (_totalLocked(m) == 0) {
            _removeMiner(msg.sender);
            delete m.tranches;
        }

        require(deepfiToken.transfer(msg.sender, amount), "Token return failed");
        emit Withdrawn(msg.sender, amount);
    }

    function advanceEpoch() external nonReentrant {
        require(block.timestamp >= currentEpochStartTime + EPOCH_DURATION, "Epoch duration not reached");

        uint64 endTime = uint64(currentEpochStartTime + EPOCH_DURATION);
        uint256 keeperNative;
        uint256 keeperDeepfi;
        uint256 keeperReward;

        // Freeze every miner's weight into the epoch being closed — claims
        // read this snapshot, so no later lock/withdraw can rewrite history.
        uint256 weight;
        for (uint256 i = 0; i < allMiners.length; i++) {
            uint256 w = getMiningPowerAt(allMiners[i], endTime);
            if (w > 0) epochWeight[currentEpoch][allMiners[i]] = w;
            weight += w;
        }

        // No miners -> carry the pending pools into the next epoch instead of
        // finalizing an epoch whose rewards could never be claimed.
        if (weight > 0) {
            keeperNative = (pendingNativePool * KEEPER_REWARD_BPS) / 10000;
            keeperDeepfi = (pendingDeepfiPool * KEEPER_REWARD_BPS) / 10000;
            keeperReward = (pendingRewardPool * KEEPER_REWARD_BPS) / 10000;

            uint256 epochNative = pendingNativePool - keeperNative;
            uint256 epochDeepfi = pendingDeepfiPool - keeperDeepfi;
            uint256 epochReward = pendingRewardPool - keeperReward;

            epochs[currentEpoch] = Epoch({
                nativeRewardPool: epochNative,
                deepfiRewardPool: epochDeepfi,
                rewardPool: epochReward,
                totalWeight: weight,
                endTime: endTime,
                finalized: true
            });
            emit EpochAdvanced(currentEpoch, epochNative, epochDeepfi, epochReward, weight, msg.sender);

            // Every state change completes before any call out — a re-entrant
            // settle hits the duration check on the already-rolled epoch.
            pendingNativePool = 0;
            pendingDeepfiPool = 0;
            pendingRewardPool = 0;
        }

        currentEpoch++;
        currentEpochStartTime = block.timestamp;

        if (keeperNative > 0) {
            _sendNative(msg.sender, keeperNative);
        }
        if (keeperDeepfi > 0) {
            require(deepfiToken.transfer(msg.sender, keeperDeepfi), "Keeper DeepFi transfer failed");
        }
        // The external reward token can fail (pause/blacklist/keeper is a
        // blocked address) — carry the keeper cut into the next epoch
        // instead of letting one bad transfer stall settlement forever.
        if (keeperReward > 0) {
            try rewardToken.transfer(msg.sender, keeperReward) returns (bool ok) {
                if (!ok) pendingRewardPool += keeperReward;
            } catch {
                pendingRewardPool += keeperReward;
            }
        }
    }

    function claim(uint256 epochId) public nonReentrant {
        _claim(epochId);
    }

    function claimBatch(uint256[] calldata epochIds) external nonReentrant {
        for (uint256 i = 0; i < epochIds.length; i++) {
            _claim(epochIds[i]);
        }
    }

    function _claim(uint256 epochId) internal {
        require(epochId < currentEpoch, "Epoch not yet finalized");
        require(!epochClaimed[epochId][msg.sender], "Already claimed");
        Epoch memory ep = epochs[epochId];
        require(ep.finalized, "Epoch not finalized");

        // The weight frozen at settle — no lock needed at claim time, so
        // settled rewards survive a full withdraw or emergency exit.
        uint256 power = epochWeight[epochId][msg.sender];
        require(power > 0 && ep.totalWeight > 0, "No share in epoch");

        epochClaimed[epochId][msg.sender] = true;

        uint256 userNative = (ep.nativeRewardPool * power) / ep.totalWeight;
        uint256 userDeepfi = (ep.deepfiRewardPool * power) / ep.totalWeight;
        uint256 userReward = (ep.rewardPool * power) / ep.totalWeight;

        if (userNative > 0) {
            _sendNative(msg.sender, userNative);
        }
        if (userDeepfi > 0) {
            require(deepfiToken.transfer(msg.sender, userDeepfi), "DeepFi transfer failed");
        }
        if (userReward > 0) {
            require(rewardToken.transfer(msg.sender, userReward), "Reward transfer failed");
        }

        emit Claimed(msg.sender, epochId, userNative, userDeepfi, userReward);
    }

    /// @notice Exit before maturity: 90% back, 10% to the pool. Forfeits all
    /// unclaimed epoch rewards (lockedAmount must be > 0 to claim).
    function emergencyExit() external nonReentrant {
        Miner storage m = _miners[msg.sender];
        uint256 amount = _totalLocked(m);
        require(amount > 0, "No active lock");

        uint256 penalty = (amount * EMERGENCY_PENALTY_BPS) / 10000;
        uint256 returned = amount - penalty;

        delete m.tranches;
        totalStaked -= amount;
        _removeMiner(msg.sender);

        pendingDeepfiPool += penalty;

        require(deepfiToken.transfer(msg.sender, returned), "Token return failed");

        emit EmergencyExit(msg.sender, returned, penalty);
    }

    function renounceOwnership() external onlyOwner {
        renounced = true;
        owner = address(0);
        emit OwnershipRenounced(msg.sender);
    }

    function minersCount() external view returns (uint256) {
        return allMiners.length;
    }

    /// @dev plain call, not .transfer — contract/multisig miner wallets must
    /// be able to receive HYPE rewards too.
    function _sendNative(address to, uint256 amount) internal {
        (bool ok,) = to.call{value: amount}("");
        require(ok, "Native transfer failed");
    }

    function _totalLocked(Miner storage m) internal view returns (uint256 total) {
        for (uint256 i = 0; i < m.tranches.length; i++) {
            total += m.tranches[i].lockedAmount;
        }
    }

    function _removeMiner(address minerAddr) internal {
        uint256 i = _indexOf[minerAddr];
        if (i == 0) return;
        uint256 last = allMiners.length;
        if (i != last) {
            address tail = allMiners[last - 1];
            allMiners[i - 1] = tail;
            _indexOf[tail] = i;
        }
        allMiners.pop();
        delete _indexOf[minerAddr];
        totalMinersCount--;
    }
}
