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
}

/**
 * @title DeepFi AgentRegistry
 * @notice Frame for the agent marketplace. Not deployed. Listing a model
 * buys no machine.
 *
 * Q2 marketplace. listModel records a name and a wNVDAx price.
 * pay escrows that price against one rig. The call stays unanswered
 * until that rig's operator serves it.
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
 * A served call pays the operator their share and deposits the rest into
 * the mining reward pool. The split is fixed in the constructor. It is
 * not the 3% trade-tax target. The only admin act is renounceOwnership.
 */
contract AgentRegistry {
    IERC20 public immutable payment;
    IMiningReward public immutable mining;
    uint256 public immutable operatorBps;
    uint256 public immutable minerBps;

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
        bool serving;
    }

    struct Call {
        address caller;
        uint256 modelId;
        uint256 rigId;
        uint256 escrow;
        bytes32 answer;
        bool served;
        bool refunded;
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
    event CallServed(uint256 indexed callId, address indexed operator, uint256 operatorAmount, uint256 minerAmount, bytes32 answer);
    event CallRefunded(uint256 indexed callId, address indexed caller, uint256 escrow);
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

    constructor(address _payment, address _mining, uint256 _operatorBps, uint256 _minerBps) {
        require(_payment != address(0) && _mining != address(0), "Invalid address");
        require(IMiningReward(_mining).rewardToken() == _payment, "Payment is not the mining reward token");
        require(_operatorBps > 0 && _minerBps > 0 && _operatorBps + _minerBps == 10000, "Split must pay both");
        payment = IERC20(_payment);
        mining = IMiningReward(_mining);
        operatorBps = _operatorBps;
        minerBps = _minerBps;
        owner = msg.sender;
    }

    function listModel(bytes32 name, uint256 price) external returns (uint256 modelId) {
        require(name != bytes32(0), "Empty name");
        require(price > 0, "Empty price");
        modelId = ++modelCount;
        models[modelId] = Model({lister: msg.sender, name: name, price: price, listed: true});
        emit ModelListed(modelId, msg.sender, name, price);
    }

    function setPrice(uint256 modelId, uint256 price) external {
        Model storage model = models[modelId];
        require(msg.sender == model.lister, "Only the lister");
        require(model.listed, "Model not listed");
        require(price > 0, "Empty price");
        model.price = price;
        emit PriceSet(modelId, price);
    }

    function unlist(uint256 modelId) external {
        Model storage model = models[modelId];
        require(msg.sender == model.lister, "Only the lister");
        require(model.listed, "Model not listed");
        model.listed = false;
        emit ModelUnlisted(modelId);
    }

    /// @notice The operator brings the computer. serving starts false.
    /// Registration pulls no tokens and buys nothing.
    function registerRig(bytes32 label) external returns (uint256 rigId) {
        require(label != bytes32(0), "Empty label");
        rigId = ++rigCount;
        rigs[rigId] = Rig({operator: msg.sender, label: label, serving: false});
        emit RigRegistered(rigId, msg.sender, label);
    }

    function setServing(uint256 rigId, bool serving) external {
        Rig storage rig = rigs[rigId];
        require(msg.sender == rig.operator, "Only the operator");
        rig.serving = serving;
        emit ServingSet(rigId, serving);
    }

    function bindModel(uint256 rigId, uint256 modelId) external {
        _setBound(rigId, modelId, true);
    }

    function unbindModel(uint256 rigId, uint256 modelId) external {
        _setBound(rigId, modelId, false);
    }

    /// @notice Escrow the listed price. The call is not served here,
    /// even though a computer has to be serving before the escrow opens.
    function pay(uint256 modelId, uint256 rigId) external nonReentrant returns (uint256 callId) {
        Model storage model = models[modelId];
        Rig storage rig = rigs[rigId];
        require(model.listed, "Model not listed");
        require(rig.operator != address(0), "Unknown rig");
        require(bound[rigId][modelId], "Rig does not serve this model");
        require(rig.serving, "No computer serving");

        uint256 beforeBal = payment.balanceOf(address(this));
        require(payment.transferFrom(msg.sender, address(this), model.price), "Payment failed");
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
            refunded: false
        });
        emit CallPaid(callId, msg.sender, modelId, rigId, got);
    }

    /// @notice The operator of the rig answers. A dark computer cannot.
    /// The miner's share is deposited into the existing mining contract.
    function serve(uint256 callId, bytes32 answer) external nonReentrant {
        Call storage c = calls[callId];
        require(c.escrow > 0 && !c.served && !c.refunded, "Call is not open");
        Rig storage rig = rigs[c.rigId];
        require(msg.sender == rig.operator, "Only the operator");
        require(rig.serving, "No computer serving");
        require(answer != bytes32(0), "Empty answer");

        uint256 escrow = c.escrow;
        uint256 operatorAmount = (escrow * operatorBps) / 10000;
        uint256 minerAmount = escrow - operatorAmount;
        require(operatorAmount > 0 && minerAmount > 0, "Split too small");

        c.served = true;
        c.answer = answer;
        c.escrow = 0;

        require(payment.transfer(rig.operator, operatorAmount), "Operator transfer failed");
        require(payment.approve(address(mining), minerAmount), "Approve failed");
        mining.depositReward(minerAmount);
        emit CallServed(callId, rig.operator, operatorAmount, minerAmount, answer);
    }

    /// @notice The caller takes the escrow back when nobody has answered.
    function refund(uint256 callId) external nonReentrant {
        Call storage c = calls[callId];
        require(msg.sender == c.caller, "Only the caller");
        require(c.escrow > 0 && !c.served && !c.refunded, "Call is not open");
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

    function _setBound(uint256 rigId, uint256 modelId, bool on) internal {
        Rig storage rig = rigs[rigId];
        require(msg.sender == rig.operator, "Only the operator");
        require(models[modelId].lister != address(0), "Unknown model");
        bound[rigId][modelId] = on;
        emit ModelBound(rigId, modelId, on);
    }
}
