// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IERC20Q {
    function balanceOf(address account) external view returns (uint256);
    function transfer(address recipient, uint256 amount) external returns (bool);
    function transferFrom(address sender, address recipient, uint256 amount) external returns (bool);
}

/**
 * @title DeepFi mining with a one-time hash check on the lock.
 * @notice A separate contract from MiningContractV2 and from the vault.
 * Locking here does not read or move a position that is already inside
 * MiningContractV2. The miner sends tokens from their own wallet.
 *
 * The account key claims an hourly reward and can lock more. It cannot
 * withdraw the lock, and it cannot take the immediate exit. Those two
 * exits need 256 keccak256 preimages. One key signs once. The message
 * binds this chain, this contract, the miner, the action, the amount,
 * and the next commitment. An empty or repeated next commitment is
 * rejected, and the commitment rotates before the token moves.
 *
 * Schedule, same as the live mining contract: no power in the first hour,
 * full power at day 21, 10% of the lock withdrawable per day after that,
 * the whole lock withdrawable at day 31. The immediate exit works any day,
 * returns 90%, and leaves 10% in the pool. A reward already settled can
 * still be claimed after either exit.
 *
 * This is not SLH-DSA and not NIST category 1. The assumption is keccak256
 * preimage resistance. Shor's algorithm does not apply to this check.
 * Account keys stay ordinary.
 */
contract MiningContractQ {
    IERC20Q public immutable deepfiToken;
    IERC20Q public rewardToken;
    address public owner;
    bool public renounced;

    uint256 public constant COMMITMENT_PERIOD = 21 days;
    uint256 public constant EPOCH_DURATION = 1 hours;
    uint256 public constant MAX_WALLET_LOCK = 20_000_000 * 10**18;
    uint256 public constant EMERGENCY_PENALTY_BPS = 1000;
    uint256 public constant KEEPER_REWARD_BPS = 10;
    uint256 public constant MIN_LOCK = 1_000 * 10**18;
    uint256 public constant MAX_TRANCHES = 32;
    uint8 public constant ACTION_WITHDRAW = 1;
    uint8 public constant ACTION_EXIT = 2;
    bytes32 public constant DOMAIN = keccak256("DeepFi.MiningContractQ.v1");

    struct Tranche {
        uint256 lockedAmount;
        uint256 original;
        uint64 startTime;
        uint256 withdrawn;
    }

    struct Miner {
        Tranche[] tranches;
    }

    struct Epoch {
        uint256 nativeRewardPool;
        uint256 deepfiRewardPool;
        uint256 rewardPool;
        uint256 totalWeight;
        uint64 endTime;
        bool finalized;
    }

    uint256 public currentEpoch;
    uint256 public currentEpochStartTime;
    uint256 public totalStaked;
    uint256 public totalMinersCount;

    uint256 public pendingNativePool;
    uint256 public pendingDeepfiPool;
    uint256 public pendingRewardPool;

    mapping(address => Miner) internal _miners;
    mapping(address => bytes32) public commitment;
    mapping(uint256 => Epoch) public epochs;
    mapping(uint256 => mapping(address => bool)) public epochClaimed;
    mapping(uint256 => mapping(address => uint256)) public epochWeight;
    address[] public allMiners;
    mapping(address => uint256) private _indexOf;

    event Locked(address indexed miner, uint256 amount, uint256 timestamp);
    event KeySet(address indexed miner, bytes32 commitment);
    event Rotated(address indexed miner, bytes32 indexed oldCommitment, bytes32 indexed newCommitment);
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
        deepfiToken = IERC20Q(_deepfiToken);
        owner = msg.sender;
        currentEpoch = 1;
        currentEpochStartTime = block.timestamp;
    }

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

    /// @notice The hash a one-time key signs. `amount` is the locked total
    /// for an exit, and the currently unlocked total for a withdraw.
    function exitMessage(address miner, uint8 action, uint256 amount, bytes32 nextCommitment) public view returns (bytes32) {
        return keccak256(abi.encodePacked(DOMAIN, block.chainid, address(this), miner, action, amount, nextCommitment));
    }

    function setRewardToken(address token) external onlyOwner {
        require(token != address(0), "Invalid reward token");
        require(token != address(deepfiToken), "Reward token cannot be the lock token");
        require(address(rewardToken) == address(0), "Reward token already set");
        rewardToken = IERC20Q(token);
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
        uint256 received;
        if (deepfiAmount > 0) {
            uint256 beforeBal = deepfiToken.balanceOf(address(this));
            require(deepfiToken.transferFrom(msg.sender, address(this), deepfiAmount), "DeepFi transfer failed");
            received = deepfiToken.balanceOf(address(this)) - beforeBal;
            require(received > 0, "Nothing received");
            pendingDeepfiPool += received;
        }
        emit RevenueDeposited(msg.sender, msg.value, received);
    }

    function depositReward(uint256 amount) external {
        require(address(rewardToken) != address(0), "Reward token not set");
        uint256 beforeBal = rewardToken.balanceOf(address(this));
        require(rewardToken.transferFrom(msg.sender, address(this), amount), "Reward transfer failed");
        uint256 received = rewardToken.balanceOf(address(this)) - beforeBal;
        require(received > 0, "Nothing received");
        pendingRewardPool += received;
        emit RewardDeposited(msg.sender, received);
    }

    function getMiningPowerAt(address minerAddr, uint256 t) public view returns (uint256 power) {
        Miner storage m = _miners[minerAddr];
        for (uint256 i = 0; i < m.tranches.length; i++) {
            Tranche storage tr = m.tranches[i];
            if (tr.lockedAmount == 0 || t <= tr.startTime) continue;
            uint256 elapsed = t - tr.startTime;
            if (elapsed <= EPOCH_DURATION) continue;
            if (elapsed >= COMMITMENT_PERIOD) {
                power += tr.lockedAmount;
            } else {
                uint256 rampBps = 500 + (9500 * elapsed) / COMMITMENT_PERIOD;
                power += (tr.lockedAmount * rampBps) / 10000;
            }
        }
    }

    function getMiningPower(address minerAddr) public view returns (uint256) {
        return getMiningPowerAt(minerAddr, block.timestamp);
    }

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

    function computeTotalMiningPowerAt(uint256 t) public view returns (uint256 totalWeight) {
        for (uint256 i = 0; i < allMiners.length; i++) {
            totalWeight += getMiningPowerAt(allMiners[i], t);
        }
    }

    /// @notice Lock tokens already in the caller's wallet. The first lock
    /// stores the key. A later lock must name that same key.
    function lock(uint256 amount, bytes32 keyCommitment) external nonReentrant {
        require(amount >= MIN_LOCK, "Below minimum lock");
        Miner storage m = _miners[msg.sender];
        require(m.tranches.length < MAX_TRANCHES, "Tranche limit reached");
        bytes32 current = commitment[msg.sender];
        if (current == bytes32(0)) {
            require(keyCommitment != bytes32(0), "Empty commitment");
        } else {
            require(keyCommitment == current, "Key already set");
        }

        uint256 beforeBal = deepfiToken.balanceOf(address(this));
        require(deepfiToken.transferFrom(msg.sender, address(this), amount), "Transfer failed");
        uint256 received = deepfiToken.balanceOf(address(this)) - beforeBal;
        require(received >= MIN_LOCK, "Below minimum lock");

        uint256 curLocked = _totalLocked(m);
        require(curLocked + received <= MAX_WALLET_LOCK, "Exceeds 2% wallet cap (20M DeepFi)");

        if (current == bytes32(0)) {
            commitment[msg.sender] = keyCommitment;
            emit KeySet(msg.sender, keyCommitment);
        }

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

    /// @notice Anyone may submit the miner's signature. The tokens go to the
    /// miner. The account key is not enough.
    function withdraw(
        address miner,
        bytes32 nextCommitment,
        bytes32[512] calldata pub,
        bytes32[256] calldata sig
    ) external nonReentrant {
        uint256 amount = unlockedAmount(miner);
        require(amount > 0, "Nothing unlocked yet");
        _useKey(miner, ACTION_WITHDRAW, amount, nextCommitment, pub, sig);

        Miner storage m = _miners[miner];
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
        require(remaining == 0, "Unlock accounting");
        totalStaked -= amount;

        if (_totalLocked(m) == 0) {
            _removeMiner(miner);
            delete m.tranches;
        }

        require(deepfiToken.transfer(miner, amount), "Token return failed");
        emit Withdrawn(miner, amount);
    }

    /// @notice Immediate exit, any day. 90% returns to the miner. 10% stays
    /// in the pool. The signature names the whole locked amount.
    function emergencyExit(
        address miner,
        bytes32 nextCommitment,
        bytes32[512] calldata pub,
        bytes32[256] calldata sig
    ) external nonReentrant {
        Miner storage m = _miners[miner];
        uint256 amount = _totalLocked(m);
        require(amount > 0, "No active lock");
        _useKey(miner, ACTION_EXIT, amount, nextCommitment, pub, sig);

        uint256 penalty = (amount * EMERGENCY_PENALTY_BPS) / 10000;
        uint256 returned = amount - penalty;

        delete m.tranches;
        totalStaked -= amount;
        _removeMiner(miner);
        pendingDeepfiPool += penalty;

        require(deepfiToken.transfer(miner, returned), "Token return failed");
        emit EmergencyExit(miner, returned, penalty);
    }

    function advanceEpoch() external nonReentrant {
        require(block.timestamp >= currentEpochStartTime + EPOCH_DURATION, "Epoch duration not reached");

        uint64 endTime = uint64(currentEpochStartTime + EPOCH_DURATION);
        uint256 keeperNative;
        uint256 keeperDeepfi;
        uint256 keeperReward;

        uint256 weight;
        for (uint256 i = 0; i < allMiners.length; i++) {
            uint256 w = getMiningPowerAt(allMiners[i], endTime);
            if (w > 0) epochWeight[currentEpoch][allMiners[i]] = w;
            weight += w;
        }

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

    function renounceOwnership() external onlyOwner {
        renounced = true;
        owner = address(0);
        emit OwnershipRenounced(msg.sender);
    }

    function minersCount() external view returns (uint256) {
        return allMiners.length;
    }

    function _claim(uint256 epochId) internal {
        require(epochId < currentEpoch, "Epoch not yet finalized");
        require(!epochClaimed[epochId][msg.sender], "Already claimed");
        Epoch memory ep = epochs[epochId];
        require(ep.finalized, "Epoch not finalized");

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

    function _useKey(
        address miner,
        uint8 action,
        uint256 amount,
        bytes32 nextCommitment,
        bytes32[512] calldata pub,
        bytes32[256] calldata sig
    ) internal {
        bytes32 current = commitment[miner];
        require(current != bytes32(0), "No key");
        require(nextCommitment != bytes32(0) && nextCommitment != current, "Bad next commitment");
        require(keccak256(abi.encodePacked(pub)) == current, "Wrong key");
        bytes32 msgHash = exitMessage(miner, action, amount, nextCommitment);
        unchecked {
            for (uint256 i = 0; i < 256; i++) {
                uint256 bit = (uint256(msgHash) >> i) & 1;
                require(keccak256(abi.encodePacked(sig[i])) == pub[2 * i + bit], "Bad sig");
            }
        }
        commitment[miner] = nextCommitment;
        emit Rotated(miner, current, nextCommitment);
    }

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
