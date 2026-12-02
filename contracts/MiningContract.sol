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
 * @title DeepFi MiningContract
 * @notice Time-weighted mining for DeepFi on Elysium (chainId 99901).
 * Ported from GPUFi MiningContract v2 — fixes kept:
 * 1. claim() pays power evaluated at the epoch END timestamp for both the
 *    miner's numerator and the snapshot denominator — no more overdraw,
 *    and Σ claims of an epoch can never exceed its pool.
 * 2. withdraw(): after the 21-day commitment the lock unlocks 10% per day
 *    of the ORIGINAL lock; by day 31 it is fully out with zero penalty.
 * 3. allMiners holds ACTIVE miners only (swap-and-pop removal), so
 *    advanceEpoch gas is bounded by real participation; dead sybil slots
 *    can no longer accumulate forever.
 * 4. Topping up a lock restarts the ramp clock — no retroactive inflation.
 * 5. emergencyExit still forfeits unclaimed rewards (documented rule).
 *
 * DeepFi delta: third reward pool for an external ERC20 rewardToken
 * (wNVDAx). Native (HYPE) rewards are deposited via receive()/depositRevenue;
 * the wNVDAx pool is funded via depositReward() after the owner sets the
 * reward token address once.
 */
contract MiningContract {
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

    struct Miner {
        uint256 lockedAmount;     // tokens still locked (shrinks on withdraw/exit)
        uint256 originalLock;     // base for the 10%/day unlock schedule
        uint256 lockStartTime;    // ramp + unlock clock; reset by every lock()
        uint256 unlockedWithdrawn;// DeepFi already taken out via withdraw()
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

    mapping(address => Miner) public miners;
    mapping(uint256 => Epoch) public epochs;
    mapping(uint256 => mapping(address => bool)) public epochClaimed;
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

    constructor(address _deepfiToken) {
        require(_deepfiToken != address(0), "Invalid token address");
        deepfiToken = IERC20(_deepfiToken);
        owner = msg.sender;
        currentEpoch = 1;
        currentEpochStartTime = block.timestamp;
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

    /// @notice Mining power at timestamp `t`: 5% ramp to 100% over 21 days.
    /// Evaluating at the epoch end keeps shares identical at any claim time.
    function getMiningPowerAt(address minerAddr, uint256 t) public view returns (uint256) {
        Miner memory m = miners[minerAddr];
        if (m.lockedAmount == 0 || t <= m.lockStartTime) return 0;

        uint256 elapsed = t - m.lockStartTime;
        if (elapsed >= COMMITMENT_PERIOD) {
            return m.lockedAmount; // 100% power
        }
        uint256 rampBps = 500 + (9500 * elapsed) / COMMITMENT_PERIOD;
        return (m.lockedAmount * rampBps) / 10000;
    }

    function getMiningPower(address minerAddr) public view returns (uint256) {
        return getMiningPowerAt(minerAddr, block.timestamp);
    }

    /// @notice DeepFi currently withdrawable: 10% of originalLock per full day
    /// after the 21-day commitment, minus what was already withdrawn.
    function unlockedAmount(address minerAddr) public view returns (uint256) {
        Miner memory m = miners[minerAddr];
        if (m.lockedAmount == 0 || m.originalLock == 0) return 0;
        uint256 elapsed = block.timestamp - m.lockStartTime;
        if (elapsed <= COMMITMENT_PERIOD) return 0;

        uint256 daysPast = (elapsed - COMMITMENT_PERIOD) / 1 days;
        uint256 unlocked = (m.originalLock * daysPast * 10) / 100;
        if (unlocked > m.unlockedWithdrawn + m.lockedAmount) {
            unlocked = m.unlockedWithdrawn + m.lockedAmount;
        }
        if (unlocked <= m.unlockedWithdrawn) return 0;
        return unlocked - m.unlockedWithdrawn;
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

    function lock(uint256 amount) external {
        require(amount >= MIN_LOCK, "Below minimum lock");
        Miner storage m = miners[msg.sender];
        require(m.lockedAmount + amount <= MAX_WALLET_LOCK, "Exceeds 2% wallet cap (20M DeepFi)");

        require(deepfiToken.transferFrom(msg.sender, address(this), amount), "Transfer failed");

        // Every lock restarts the 21-day ramp/unlock clock and rebases the
        // unlock schedule onto the new total — no retroactive weight.
        m.lockedAmount += amount;
        m.originalLock = m.lockedAmount;
        m.lockStartTime = block.timestamp;
        m.unlockedWithdrawn = 0;
        totalStaked += amount;

        if (_indexOf[msg.sender] == 0) {
            _indexOf[msg.sender] = allMiners.length + 1;
            allMiners.push(msg.sender);
            totalMinersCount++;
        }

        emit Locked(msg.sender, amount, block.timestamp);
    }

    /// @notice Withdraw the unlocked part of a lock: 10%/day after day 21.
    /// Remaining locked amount keeps full mining power; taking tokens out
    /// shrinks power proportionally.
    function withdraw() external {
        Miner storage m = miners[msg.sender];
        uint256 amount = unlockedAmount(msg.sender);
        require(amount > 0, "Nothing unlocked yet");

        m.lockedAmount -= amount;
        m.unlockedWithdrawn += amount;
        totalStaked -= amount;

        if (m.lockedAmount == 0) {
            _removeMiner(msg.sender);
            m.originalLock = 0;
            m.unlockedWithdrawn = 0;
        }

        require(deepfiToken.transfer(msg.sender, amount), "Token return failed");
        emit Withdrawn(msg.sender, amount);
    }

    function advanceEpoch() external {
        require(block.timestamp >= currentEpochStartTime + EPOCH_DURATION, "Epoch duration not reached");

        uint64 endTime = uint64(currentEpochStartTime + EPOCH_DURATION);
        uint256 weight = computeTotalMiningPowerAt(endTime);

        // No miners -> carry the pending pools into the next epoch instead of
        // finalizing an epoch whose rewards could never be claimed.
        if (weight > 0) {
            uint256 keeperNative = (pendingNativePool * KEEPER_REWARD_BPS) / 10000;
            uint256 keeperDeepfi = (pendingDeepfiPool * KEEPER_REWARD_BPS) / 10000;
            uint256 keeperReward = (pendingRewardPool * KEEPER_REWARD_BPS) / 10000;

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

            if (keeperNative > 0) {
                _sendNative(msg.sender, keeperNative);
            }
            if (keeperDeepfi > 0) {
                require(deepfiToken.transfer(msg.sender, keeperDeepfi), "Keeper DeepFi transfer failed");
            }
            // The external reward token can fail (pause/blacklist/keeper is a
            // blocked address) — carry the keeper cut into the next epoch
            // instead of letting one bad transfer stall settlement forever.
            uint256 carryReward = 0;
            if (keeperReward > 0) {
                try rewardToken.transfer(msg.sender, keeperReward) returns (bool ok) {
                    if (!ok) carryReward = keeperReward;
                } catch {
                    carryReward = keeperReward;
                }
            }

            emit EpochAdvanced(currentEpoch, epochNative, epochDeepfi, epochReward, weight, msg.sender);

            pendingNativePool = 0;
            pendingDeepfiPool = 0;
            pendingRewardPool = carryReward;
        }

        currentEpoch++;
        currentEpochStartTime = block.timestamp;
    }

    function claim(uint256 epochId) public {
        require(epochId < currentEpoch, "Epoch not yet finalized");
        require(!epochClaimed[epochId][msg.sender], "Already claimed");
        Epoch memory ep = epochs[epochId];
        require(ep.finalized, "Epoch not finalized");

        Miner memory m = miners[msg.sender];
        require(m.lockedAmount > 0, "No locked tokens");

        // Power at the epoch END — identical to what the snapshot counted,
        // so Σ claims of this epoch can never exceed its pools.
        uint256 power = getMiningPowerAt(msg.sender, ep.endTime);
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

    function claimBatch(uint256[] calldata epochIds) external {
        for (uint256 i = 0; i < epochIds.length; i++) {
            claim(epochIds[i]);
        }
    }

    /// @notice Exit before maturity: 90% back, 10% to the pool. Forfeits all
    /// unclaimed epoch rewards (lockedAmount must be > 0 to claim).
    function emergencyExit() external {
        Miner storage m = miners[msg.sender];
        uint256 amount = m.lockedAmount;
        require(amount > 0, "No active lock");

        uint256 penalty = (amount * EMERGENCY_PENALTY_BPS) / 10000;
        uint256 returned = amount - penalty;

        m.lockedAmount = 0;
        m.originalLock = 0;
        m.unlockedWithdrawn = 0;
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
