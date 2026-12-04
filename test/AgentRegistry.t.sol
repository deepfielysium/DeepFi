// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {AgentRegistry} from "../contracts/AgentRegistry.sol";
import {MiningContractV2} from "../contracts/MiningContractV2.sol";
import {DeepFiToken} from "../contracts/DeepFiToken.sol";

interface VmReg {
    function prank(address) external;
    function deal(address, uint256) external;
    function warp(uint256) external;
}
address constant HEVM_REG = address(uint160(uint256(keccak256("hevm cheat code"))));

contract MockWnvdax {
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;
    function mint(address to, uint256 amount) external {
        balanceOf[to] += amount;
    }
    function transfer(address to, uint256 amount) external returns (bool) {
        require(balanceOf[msg.sender] >= amount, "bal");
        balanceOf[msg.sender] -= amount;
        balanceOf[to] += amount;
        return true;
    }
    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        return true;
    }
    function transferFrom(address from, address to, uint256 amount) external virtual returns (bool) {
        require(allowance[from][msg.sender] >= amount, "allowance");
        allowance[from][msg.sender] -= amount;
        require(balanceOf[from] >= amount, "bal");
        balanceOf[from] -= amount;
        balanceOf[to] += amount;
        return true;
    }
}

contract MockFeeWnvdax is MockWnvdax {
    function transferFrom(address from, address to, uint256 amount) external override returns (bool) {
        require(allowance[from][msg.sender] >= amount, "allowance");
        allowance[from][msg.sender] -= amount;
        require(balanceOf[from] >= amount, "bal");
        balanceOf[from] -= amount;
        balanceOf[to] += (amount * 9) / 10;
        return true;
    }
}

contract AgentRegistryTest {
    VmReg vm = VmReg(HEVM_REG);
    DeepFiToken deepfi;
    MockWnvdax wnvda;
    MiningContractV2 mining;
    MiningContractV2 next;
    AgentRegistry reg;

    address caller = address(0xCA11);
    address operator = address(0x0B0B);
    address stranger = address(0xBEEF);
    uint256 constant PRICE = 100 ether;
    bytes32 constant NAME = "model-a";
    bytes32 constant LABEL = "operator-rig";
    bytes32 constant ANSWER = keccak256("answered");

    function setUp() public {
        deepfi = new DeepFiToken();
        wnvda = new MockWnvdax();
        mining = new MiningContractV2(address(deepfi));
        mining.setRewardToken(address(wnvda));
        next = new MiningContractV2(address(deepfi));
        next.setRewardToken(address(wnvda));
        reg = new AgentRegistry();
        reg.arm(address(wnvda), address(mining), address(next));
        wnvda.mint(caller, 1_000 ether);
    }

    function _reverted(bool ok) internal pure {
        require(!ok, "expected revert");
    }

    function _listAndArm() internal returns (uint256 modelId, uint256 rigId) {
        vm.prank(caller);
        modelId = reg.listModel(NAME, PRICE);
        vm.prank(operator);
        rigId = reg.registerRig(LABEL);
        vm.prank(operator);
        reg.bindModel(rigId, modelId);
        vm.prank(operator);
        reg.setServing(rigId, true);
    }

    function _pay(uint256 modelId, uint256 rigId) internal returns (uint256 callId) {
        vm.prank(caller);
        wnvda.approve(address(reg), PRICE);
        vm.prank(caller);
        callId = reg.pay(modelId, rigId, PRICE);
    }

    function test_register_pulls_no_tokens() public {
        uint256 beforeBal = wnvda.balanceOf(address(reg));
        vm.prank(operator);
        uint256 rigId = reg.registerRig(LABEL);
        (address who,, uint64 beat) = reg.rigs(rigId);
        require(who == operator, "operator");
        require(beat == 0 && !reg.isServing(rigId), "starts dark");
        require(wnvda.balanceOf(address(reg)) == beforeBal, "no tokens");
    }

    function test_a_dark_computer_takes_nothing() public {
        vm.prank(caller);
        uint256 modelId = reg.listModel(NAME, PRICE);
        vm.prank(operator);
        uint256 rigId = reg.registerRig(LABEL);
        vm.prank(operator);
        reg.bindModel(rigId, modelId);
        uint256 beforeBal = wnvda.balanceOf(caller);
        vm.prank(caller);
        wnvda.approve(address(reg), PRICE);
        vm.prank(caller);
        try reg.pay(modelId, rigId, PRICE) returns (uint256) { _reverted(true); } catch { _reverted(false); }
        require(wnvda.balanceOf(caller) == beforeBal, "nothing taken");
        require(wnvda.balanceOf(address(reg)) == 0, "nothing held");
        require(reg.callCount() == 0, "no call");
        require(mining.pendingRewardPool() == 0, "pool untouched");
    }

    function test_a_stale_heartbeat_releases_and_takes_nothing_more() public {
        (uint256 modelId, uint256 rigId) = _listAndArm();
        uint256 callId = _pay(modelId, rigId);
        vm.warp(block.timestamp + reg.HEARTBEAT() + 1);
        require(!reg.isServing(rigId), "stale");

        vm.prank(operator);
        try reg.serve(callId, ANSWER) { _reverted(true); } catch { _reverted(false); }

        uint256 beforeBal = wnvda.balanceOf(caller);
        vm.prank(caller);
        reg.refund(callId);
        require(wnvda.balanceOf(caller) == beforeBal + PRICE, "released");

        vm.prank(caller);
        wnvda.approve(address(reg), PRICE);
        vm.prank(caller);
        try reg.pay(modelId, rigId, PRICE) returns (uint256) { _reverted(true); } catch { _reverted(false); }
        require(wnvda.balanceOf(address(reg)) == 0, "nothing held");

        vm.prank(operator);
        reg.beat(rigId);
        require(reg.isServing(rigId), "fresh");
        vm.prank(caller);
        uint256 again = reg.pay(modelId, rigId, PRICE);
        (,,, uint256 escrow,, bool served,,) = reg.calls(again);
        require(escrow == PRICE && !served, "paid, unanswered");
    }

    function test_pay_does_not_answer() public {
        (uint256 modelId, uint256 rigId) = _listAndArm();
        uint256 callId = _pay(modelId, rigId);
        (,,, uint256 escrow, bytes32 answer, bool served, bool refunded,) = reg.calls(callId);
        require(escrow == PRICE, "escrow");
        require(answer == bytes32(0) && !served && !refunded, "unanswered");
        require(mining.pendingRewardPool() == 0, "pool untouched");
    }

    function test_only_the_serving_operator_answers() public {
        (uint256 modelId, uint256 rigId) = _listAndArm();
        uint256 callId = _pay(modelId, rigId);

        vm.prank(stranger);
        try reg.serve(callId, ANSWER) { _reverted(true); } catch { _reverted(false); }

        vm.prank(operator);
        reg.setServing(rigId, false);
        vm.prank(operator);
        try reg.serve(callId, ANSWER) { _reverted(true); } catch { _reverted(false); }

        vm.prank(operator);
        reg.setServing(rigId, true);
        vm.prank(operator);
        reg.serve(callId, ANSWER);
        (,,, uint256 held, bytes32 posted, bool paid,, uint64 answeredAt) = reg.calls(callId);
        require(!paid && held == PRICE && posted == ANSWER && answeredAt != 0, "answered, unpaid");
        require(mining.pendingRewardPool() == 0 && wnvda.balanceOf(operator) == 0, "funds still escrowed");

        vm.prank(stranger);
        try reg.accept(callId) { _reverted(true); } catch { _reverted(false); }
        vm.prank(operator);
        try reg.serve(callId, ANSWER) { _reverted(true); } catch { _reverted(false); }

        vm.prank(caller);
        reg.accept(callId);
        uint256 operatorAmount = (PRICE * reg.OPERATOR_BPS()) / 10000;
        require(wnvda.balanceOf(operator) == operatorAmount, "operator share");
        require(mining.pendingRewardPool() == PRICE - operatorAmount, "miner share");
        require(next.pendingRewardPool() == 0, "no power, so the next pool waits");
        (,,, uint256 escrow, bytes32 answer, bool served,,) = reg.calls(callId);
        require(served && escrow == 0 && answer == ANSWER, "served");
    }

    function test_dark_call_refunds_to_the_caller() public {
        (uint256 modelId, uint256 rigId) = _listAndArm();
        uint256 callId = _pay(modelId, rigId);
        vm.prank(operator);
        reg.setServing(rigId, false);

        vm.prank(stranger);
        try reg.refund(callId) { _reverted(true); } catch { _reverted(false); }

        uint256 beforeBal = wnvda.balanceOf(caller);
        vm.prank(caller);
        reg.refund(callId);
        require(wnvda.balanceOf(caller) == beforeBal + PRICE, "refund");
        require(mining.pendingRewardPool() == 0, "pool untouched");

        vm.prank(operator);
        reg.setServing(rigId, true);
        vm.prank(operator);
        try reg.serve(callId, ANSWER) { _reverted(true); } catch { _reverted(false); }
    }

    function test_fee_on_transfer_escrows_what_arrived() public {
        MockFeeWnvdax fee = new MockFeeWnvdax();
        MiningContractV2 feeMining = new MiningContractV2(address(deepfi));
        feeMining.setRewardToken(address(fee));
        MiningContractV2 feeNext = new MiningContractV2(address(deepfi));
        feeNext.setRewardToken(address(fee));
        AgentRegistry feeReg = new AgentRegistry();
        feeReg.arm(address(fee), address(feeMining), address(feeNext));
        fee.mint(caller, PRICE);
        vm.prank(caller);
        uint256 modelId = feeReg.listModel(NAME, PRICE);
        vm.prank(operator);
        uint256 rigId = feeReg.registerRig(LABEL);
        vm.prank(operator);
        feeReg.bindModel(rigId, modelId);
        vm.prank(operator);
        feeReg.setServing(rigId, true);
        vm.prank(caller);
        fee.approve(address(feeReg), PRICE);
        vm.prank(caller);
        uint256 callId = feeReg.pay(modelId, rigId, PRICE);
        (,,, uint256 escrow,, bool served,,) = feeReg.calls(callId);
        require(escrow == (PRICE * 9) / 10, "delta");
        require(!served, "unanswered");
    }

    function test_payment_must_be_the_mining_reward_token() public {
        AgentRegistry fresh = new AgentRegistry();
        try fresh.arm(address(deepfi), address(mining), address(next)) {
            _reverted(true);
        } catch {
            _reverted(false);
        }
        try fresh.arm(address(wnvda), address(mining), address(mining)) {
            _reverted(true);
        } catch {
            _reverted(false);
        }
        require(!fresh.armed(), "stayed closed");
        require(fresh.OPERATOR_BPS() == 9500 && fresh.MINER_BPS() == 500, "the rate is the constant");
    }

    function test_a_closed_registry_takes_nothing() public {
        AgentRegistry closed = new AgentRegistry();
        require(!closed.armed(), "closed");
        uint256 beforeBal = wnvda.balanceOf(caller);
        vm.prank(caller);
        wnvda.approve(address(closed), PRICE);
        vm.prank(caller);
        try closed.listModel(NAME, PRICE) returns (uint256) { _reverted(true); } catch { _reverted(false); }
        vm.prank(caller);
        try closed.pay(1, 1, PRICE) returns (uint256) { _reverted(true); } catch { _reverted(false); }
        require(wnvda.balanceOf(caller) == beforeBal, "nothing taken");
        require(closed.modelCount() == 0 && closed.callCount() == 0, "nothing recorded");
    }

    function test_arm_is_once() public {
        try reg.arm(address(wnvda), address(mining), address(next)) { _reverted(true); } catch { _reverted(false); }
        require(reg.OPERATOR_BPS() == 9500 && reg.MINER_BPS() == 500, "split stayed");
    }

    function test_a_stranger_cannot_arm() public {
        AgentRegistry fresh = new AgentRegistry();
        vm.prank(stranger);
        try fresh.arm(address(wnvda), address(mining), address(next)) { _reverted(true); } catch { _reverted(false); }
        require(!fresh.armed(), "stranger armed it");
    }

    function test_renounce_before_arm_closes_the_split() public {
        AgentRegistry fresh = new AgentRegistry();
        fresh.renounceOwnership();
        try fresh.arm(address(wnvda), address(mining), address(next)) { _reverted(true); } catch { _reverted(false); }
        require(!fresh.armed(), "still unset");
    }

    function test_renounce_is_the_only_admin_act() public {
        reg.renounceOwnership();
        require(reg.owner() == address(0), "renounced");
        try reg.renounceOwnership() { _reverted(true); } catch { _reverted(false); }
    }

    function test_a_raised_price_takes_nothing() public {
        address lister = address(0x1157);
        vm.prank(lister);
        uint256 modelId = reg.listModel(NAME, PRICE);
        vm.prank(operator);
        uint256 rigId = reg.registerRig(LABEL);
        vm.prank(operator);
        reg.bindModel(rigId, modelId);
        vm.prank(operator);
        reg.setServing(rigId, true);
        vm.prank(lister);
        reg.setPrice(modelId, PRICE * 2);
        vm.prank(caller);
        wnvda.approve(address(reg), PRICE * 2);
        uint256 beforeBal = wnvda.balanceOf(caller);
        vm.prank(caller);
        try reg.pay(modelId, rigId, PRICE) returns (uint256) { _reverted(true); } catch { _reverted(false); }
        require(wnvda.balanceOf(caller) == beforeBal, "nothing taken");
        require(reg.callCount() == 0, "no call");
    }

    function test_a_lower_price_charges_the_lower_one() public {
        (uint256 modelId, uint256 rigId) = _listAndArm();
        vm.prank(caller);
        reg.setPrice(modelId, PRICE / 2);
        vm.prank(caller);
        wnvda.approve(address(reg), PRICE);
        vm.prank(caller);
        uint256 callId = reg.pay(modelId, rigId, PRICE);
        (,,, uint256 escrow,,,,) = reg.calls(callId);
        require(escrow == PRICE / 2, "lower price");
        require(wnvda.balanceOf(caller) == 1_000 ether - PRICE / 2, "charged the list price");
    }

    function test_a_junk_answer_can_be_refunded() public {
        (uint256 modelId, uint256 rigId) = _listAndArm();
        uint256 callId = _pay(modelId, rigId);
        vm.prank(operator);
        reg.serve(callId, bytes32(uint256(1)));
        require(mining.pendingRewardPool() == 0, "unpaid");
        uint256 beforeBal = wnvda.balanceOf(caller);
        vm.prank(caller);
        reg.refund(callId);
        require(wnvda.balanceOf(caller) == beforeBal + PRICE, "refunded");
        require(wnvda.balanceOf(operator) == 0, "operator got nothing");
    }

    function test_settle_waits_out_the_review() public {
        (uint256 modelId, uint256 rigId) = _listAndArm();
        uint256 callId = _pay(modelId, rigId);
        vm.prank(operator);
        reg.serve(callId, ANSWER);
        vm.prank(stranger);
        try reg.settle(callId) { _reverted(true); } catch { _reverted(false); }
        vm.warp(block.timestamp + reg.REVIEW() + 1);
        vm.prank(caller);
        try reg.refund(callId) { _reverted(true); } catch { _reverted(false); }
        vm.prank(stranger);
        reg.settle(callId);
        uint256 operatorAmount = (PRICE * reg.OPERATOR_BPS()) / 10000;
        require(wnvda.balanceOf(operator) == operatorAmount, "operator share");
        require(wnvda.balanceOf(stranger) == 0, "settler unpaid");
        require(mining.pendingRewardPool() == PRICE - operatorAmount, "miner share");
    }

    function test_a_marketplace_call_leaves_the_mining_lock() public {
        address miner = address(0xA11CE);
        deepfi.transfer(miner, 10_000 ether);
        vm.prank(miner);
        deepfi.approve(address(mining), 10_000 ether);
        vm.prank(miner);
        mining.lock(10_000 ether);
        (uint256 modelId, uint256 rigId) = _listAndArm();
        uint256 callId = _pay(modelId, rigId);
        vm.prank(operator);
        reg.serve(callId, ANSWER);
        vm.prank(caller);
        reg.accept(callId);
        (uint256 locked,,,) = mining.miners(miner);
        require(locked == 10_000 ether, "lock stayed");
        require(mining.totalStaked() == 10_000 ether, "stake stayed");
    }

    function test_miner_share_follows_power() public {
        address liveMiner = address(0x1111);
        address nextMiner = address(0x2222);
        deepfi.transfer(liveMiner, 1_000 ether);
        deepfi.transfer(nextMiner, 3_000 ether);
        vm.prank(liveMiner);
        deepfi.approve(address(mining), 1_000 ether);
        vm.prank(liveMiner);
        mining.lock(1_000 ether);
        vm.prank(nextMiner);
        deepfi.approve(address(next), 3_000 ether);
        vm.prank(nextMiner);
        next.lock(3_000 ether);
        vm.warp(block.timestamp + 1 hours + 1);

        (uint256 modelId, uint256 rigId) = _listAndArm();
        uint256 callId = _pay(modelId, rigId);
        vm.prank(operator);
        reg.serve(callId, ANSWER);
        vm.prank(caller);
        reg.accept(callId);

        uint256 minerShare = (PRICE * reg.MINER_BPS()) / 10000;
        uint256 liveWeight = mining.computeTotalMiningPowerAt(block.timestamp);
        uint256 nextWeight = next.computeTotalMiningPowerAt(block.timestamp);
        uint256 liveAmount = (minerShare * liveWeight) / (liveWeight + nextWeight);
        require(wnvda.balanceOf(operator) == PRICE - minerShare, "worker share");
        require(mining.pendingRewardPool() == liveAmount, "live power");
        require(next.pendingRewardPool() == minerShare - liveAmount, "next power");
        require(liveWeight * 3 == nextWeight, "power tracks the locks");
    }

    function test_registry_does_not_take_hype() public {
        vm.deal(address(this), 1 ether);
        (bool ok,) = address(reg).call{value: 1 ether}("");
        require(!ok, "no purchase path");
        require(address(reg).balance == 0, "empty");
    }
}
