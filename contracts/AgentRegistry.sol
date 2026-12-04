// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IERC20 {
    function balanceOf(address account) external view returns (uint256);
    function transfer(address recipient, uint256 amount) external returns (bool);
    function approve(address spender, uint256 amount) external returns (bool);
    function transferFrom(address sender, address recipient, uint256 amount) external returns (bool);
}

/// The live mining contract. This registry only calls depositReward.
/// It does not lock, withdraw, claim, or move a miner's stake.
interface IMiningReward {
    function rewardToken() external view returns (address);
    function depositReward(uint256 amount) external;
    function computeTotalMiningPowerAt(uint256 t) external view returns (uint256);
}

/**
 * @title DeepFi AgentRegistry
 * @notice Frame for the agent marketplace. A deployment can exist before
 * arm(). Until that call it takes no payment. Listing a model
 * buys no machine.
 *
 * Q2 marketplace. listModel records a name and a wNVDAx price.
 * pay takes wNVDAx only while the operator's heartbeat is fresh, and only
 * up to the max the caller passes. It does not answer the call. A stale
 * heartbeat takes nothing. serve records an answer only while that same
 * heartbeat is fresh. An answer is not a proof of computation. The caller
 * can refund it for REVIEW. After that hour, settle pays the split.
 * This contract does not call the quantum vault.
 * Q2 operators. registerRig is the operator's own computer. serving
 * starts off. DeepFi does not buy the first machine and has no
 * function that purchases hardware.
 * Q3 inference. The OpenAI-shaped endpoint is off this contract. It may
 * forward a body only after a computer is serving. See lib/agent/endpoint.ts.
 * That module is not mounted.
 * Q4 workstation. DeepFi's own 32GB card is not a special address. The
 * day the treasury pays for it, DeepFi registers like any operator and
 * the invoice is published off-chain. Nothing here buys it.
 *
 * A paid answer is a service fee, not an hourly mining reward and not the
 * 3% trade tax. The computer that answered keeps the worker share. The
 * fee share is deposited into the mining pools and those pools pay miners
 * by power, which is the split the mining contracts already run. The
 * 0.1% keeper cut stays inside the mining contract. arm() names the
 * payment token and the two pools once. It does not choose a rate.
 * Until that call this contract takes nothing.
 */
contract AgentRegistry {
    IERC20 public payment;
    IMiningReward public liveMining;
    IMiningReward public nextMining;
    /// Worker share of a service fee. The answering computer did the work.
    /// 95% matches the default fee cut a Livepeer orchestrator keeps.
    uint256 public constant OPERATOR_BPS = 9500;
    /// Fee share of a service fee. Livepeer's default passes 5% of a job's
    /// fee to delegators. Here that share is split by mining power.
    uint256 public constant MINER_BPS = 500;
    /// False until arm(). Market calls revert while this is false.
    bool public armed;
    /// A rig is serving only while its operator has beaten within this window.
    /// A dead process cannot leave the rig open.
    uint256 public constant HEARTBEAT = 90 seconds;
    /// How long the caller can reject an answer. This is not a proof the
    /// computer did the work. After it, refund is closed and settle pays.
    uint256 public constant REVIEW = 1 hours;

    address public owner;

    uint256 public modelCount;
    uint256 public rigCount;
    uint256 public callCount;

    struct Model {
        address lister;
        bytes32 name;
        uint256 price;
        bool listed;
    }

    struct Rig {
        address operator;
        bytes32 label;
        uint64 beat;
    }

    struct Call {
        address caller;
        uint256 modelId;
        uint256 rigId;
        uint256 escrow;
        bytes32 answer;
        bool served;
        bool refunded;
        uint64 answeredAt;
    }

    mapping(uint256 => Model) public models;
    mapping(uint256 => Rig) public rigs;
    mapping(uint256 => Call) public calls;
    mapping(uint256 => mapping(uint256 => bool)) public bound;

    event ModelListed(uint256 indexed modelId, address indexed lister, bytes32 name, uint256 price);
    event PriceSet(uint256 indexed modelId, uint256 price);
    event ModelUnlisted(uint256 indexed modelId);
    event RigRegistered(uint256 indexed rigId, address indexed operator, bytes32 label);
    event ServingSet(uint256 indexed rigId, bool serving);
    event ModelBound(uint256 indexed rigId, uint256 indexed modelId, bool bound);
    event CallPaid(uint256 indexed callId, address indexed caller, uint256 indexed modelId, uint256 rigId, uint256 escrow);
    event CallAnswered(uint256 indexed callId, address indexed operator, bytes32 answer);
    event CallServed(uint256 indexed callId, address indexed operator, uint256 operatorAmount, uint256 minerAmount, bytes32 answer);
    event CallRefunded(uint256 indexed callId, address indexed caller, uint256 escrow);
    event OwnershipRenounced(address indexed previousOwner);
    event RegistryArmed(address indexed payment, address indexed liveMining, address indexed nextMining);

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

    modifier whenArmed() {
        require(armed, "Registry is not open");
        _;
    }

    constructor() {
        owner = msg.sender;
    }

    /// @notice Names the payment token and the two mining pools once.
    /// The worker share and the fee share are constants. A second call reverts.
    function arm(address _payment, address _live, address _next) external onlyOwner {
        require(!armed, "Already open");
        require(_payment != address(0) && _live != address(0) && _next != address(0), "Invalid address");
        require(_live != _next, "One pool");
        require(IMiningReward(_live).rewardToken() == _payment, "Payment is not the mining reward token");
        require(IMiningReward(_next).rewardToken() == _payment, "Payment is not the mining reward token");
        payment = IERC20(_payment);
        liveMining = IMiningReward(_live);
        nextMining = IMiningReward(_next);
        armed = true;
        emit RegistryArmed(_payment, _live, _next);
    }

    function listModel(bytes32 name, uint256 price) external whenArmed returns (uint256 modelId) {
        require(name != bytes32(0), "Empty name");
        require(price > 0, "Empty price");
        modelId = ++modelCount;
        models[modelId] = Model({lister: msg.sender, name: name, price: price, listed: true});
        emit ModelListed(modelId, msg.sender, name, price);
    }

    function setPrice(uint256 modelId, uint256 price) external whenArmed {
        Model storage model = models[modelId];
        require(msg.sender == model.lister, "Only the lister");
        require(model.listed, "Model not listed");
        require(price > 0, "Empty price");
        model.price = price;
        emit PriceSet(modelId, price);
    }

    function unlist(uint256 modelId) external whenArmed {
        Model storage model = models[modelId];
        require(msg.sender == model.lister, "Only the lister");
        require(model.listed, "Model not listed");
        model.listed = false;
        emit ModelUnlisted(modelId);
    }

    /// @notice The operator brings the computer. The beat starts at zero.
    /// Registration pulls no tokens and buys nothing.
    function registerRig(bytes32 label) external whenArmed returns (uint256 rigId) {
        require(label != bytes32(0), "Empty label");
        rigId = ++rigCount;
        rigs[rigId] = Rig({operator: msg.sender, label: label, beat: 0});
        emit RigRegistered(rigId, msg.sender, label);
    }

    /// @notice True only inside HEARTBEAT of the operator's last beat.
    function isServing(uint256 rigId) public view returns (bool) {
        uint64 last = rigs[rigId].beat;
        return last != 0 && block.timestamp <= uint256(last) + HEARTBEAT;
    }

    /// @notice Refresh the heartbeat. The VPS tool calls this while it is alive.
    function beat(uint256 rigId) external whenArmed {
        _setBeat(rigId, true);
    }

    /// @notice Explicit stop. A zero beat takes no payment and answers nothing.
    function setServing(uint256 rigId, bool on) external whenArmed {
        _setBeat(rigId, on);
    }

    function bindModel(uint256 rigId, uint256 modelId) external whenArmed {
        _setBound(rigId, modelId, true);
    }

    function unbindModel(uint256 rigId, uint256 modelId) external whenArmed {
        _setBound(rigId, modelId, false);
    }

    /// @notice Take the listed price only while the rig's heartbeat is fresh
    /// and the price is within the caller's max. The tokens move after that
    /// check, and the call is still unanswered.
    function pay(uint256 modelId, uint256 rigId, uint256 maxPrice) external nonReentrant whenArmed returns (uint256 callId) {
        Model storage model = models[modelId];
        Rig storage rig = rigs[rigId];
        require(model.listed, "Model not listed");
        require(rig.operator != address(0), "Unknown rig");
        require(bound[rigId][modelId], "Rig does not serve this model");
        require(isServing(rigId), "No computer serving");
        uint256 price = model.price;
        require(price <= maxPrice, "Price above the caller's max");

        uint256 beforeBal = payment.balanceOf(address(this));
        require(payment.transferFrom(msg.sender, address(this), price), "Payment failed");
        uint256 got = payment.balanceOf(address(this)) - beforeBal;
        require(got > 0, "Nothing received");

        callId = ++callCount;
        calls[callId] = Call({
            caller: msg.sender,
            modelId: modelId,
            rigId: rigId,
            escrow: got,
            answer: bytes32(0),
            served: false,
            refunded: false,
            answeredAt: 0
        });
        emit CallPaid(callId, msg.sender, modelId, rigId, got);
    }

    /// @notice The operator records an answer. A dark computer cannot.
    /// Funds stay in escrow. Any non-zero word is accepted here, and the
    /// caller can reject it until REVIEW ends.
    function serve(uint256 callId, bytes32 answer) external nonReentrant whenArmed {
        Call storage c = calls[callId];
        require(c.escrow > 0 && !c.served && !c.refunded && c.answeredAt == 0, "Call is not open");
        Rig storage rig = rigs[c.rigId];
        require(msg.sender == rig.operator, "Only the operator");
        require(isServing(c.rigId), "No computer serving");
        require(answer != bytes32(0), "Empty answer");

        c.answer = answer;
        c.answeredAt = uint64(block.timestamp);
        emit CallAnswered(callId, msg.sender, answer);
    }

    /// @notice The caller releases the split before the review hour ends.
    function accept(uint256 callId) external nonReentrant whenArmed {
        require(msg.sender == calls[callId].caller, "Only the caller");
        require(calls[callId].answeredAt != 0, "No answer");
        _release(callId);
    }

    /// @notice After REVIEW, the split is paid. The caller can no longer refund.
    function settle(uint256 callId) external nonReentrant whenArmed {
        Call storage c = calls[callId];
        require(c.answeredAt != 0, "No answer");
        require(block.timestamp > uint256(c.answeredAt) + REVIEW, "Review open");
        _release(callId);
    }

    /// @notice The caller takes the escrow back. After an answer, this stays
    /// open only until REVIEW ends.
    function refund(uint256 callId) external nonReentrant whenArmed {
        Call storage c = calls[callId];
        require(msg.sender == c.caller, "Only the caller");
        require(c.escrow > 0 && !c.served && !c.refunded, "Call is not open");
        require(c.answeredAt == 0 || block.timestamp <= uint256(c.answeredAt) + REVIEW, "Review closed");
        uint256 escrow = c.escrow;
        c.refunded = true;
        c.escrow = 0;
        require(payment.transfer(c.caller, escrow), "Refund failed");
        emit CallRefunded(callId, c.caller, escrow);
    }

    /// @notice The only admin act. After this, nobody sets the split,
    /// the token, or the mining address. Those were fixed at construction.
    function renounceOwnership() external onlyOwner {
        owner = address(0);
        emit OwnershipRenounced(msg.sender);
    }

    function _release(uint256 callId) internal {
        Call storage c = calls[callId];
        require(c.escrow > 0 && !c.served && !c.refunded, "Call is not open");
        Rig storage rig = rigs[c.rigId];
        uint256 escrow = c.escrow;
        uint256 operatorAmount = (escrow * OPERATOR_BPS) / 10000;
        uint256 minerAmount = escrow - operatorAmount;
        require(operatorAmount > 0 && minerAmount > 0, "Split too small");

        uint256 liveWeight = liveMining.computeTotalMiningPowerAt(block.timestamp);
        uint256 nextWeight = nextMining.computeTotalMiningPowerAt(block.timestamp);
        uint256 totalWeight = liveWeight + nextWeight;
        uint256 liveAmount = totalWeight == 0 ? minerAmount : (minerAmount * liveWeight) / totalWeight;
        uint256 nextAmount = minerAmount - liveAmount;

        c.served = true;
        c.escrow = 0;

        require(payment.transfer(rig.operator, operatorAmount), "Operator transfer failed");
        _deposit(liveMining, liveAmount);
        _deposit(nextMining, nextAmount);
        emit CallServed(callId, rig.operator, operatorAmount, minerAmount, c.answer);
    }

    function _deposit(IMiningReward pool, uint256 amount) internal {
        if (amount == 0) return;
        require(payment.approve(address(pool), amount), "Approve failed");
        pool.depositReward(amount);
    }

    function _setBeat(uint256 rigId, bool on) internal {
        Rig storage rig = rigs[rigId];
        require(msg.sender == rig.operator, "Only the operator");
        rig.beat = on ? uint64(block.timestamp) : 0;
        emit ServingSet(rigId, on);
    }

    function _setBound(uint256 rigId, uint256 modelId, bool on) internal {
        Rig storage rig = rigs[rigId];
        require(msg.sender == rig.operator, "Only the operator");
        require(models[modelId].lister != address(0), "Unknown model");
        bound[rigId][modelId] = on;
        emit ModelBound(rigId, modelId, on);
    }
}
