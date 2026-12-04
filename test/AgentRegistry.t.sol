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
    AgentRegistry reg;

    address caller = address(0xCA11);
    address operator = address(0x0B0B);
    address stranger = address(0xBEEF);
    // Example only, so the arithmetic is checkable. Not a published rate,
    // and not the 3% trade-tax target.
    uint256 constant OPERATOR_BPS = 2000;
    uint256 constant MINER_BPS = 8000;
    uint256 constant PRICE = 100 ether;
    bytes32 constant NAME = "model-a";
    bytes32 constant LABEL = "operator-rig";
    bytes32 constant ANSWER = keccak256("answered");

    function setUp() public {
        deepfi = new DeepFiToken();
        wnvda = new MockWnvdax();
        mining = new MiningContractV2(address(deepfi));
        mining.setRewardToken(address(wnvda));
        reg = new AgentRegistry(address(wnvda), address(mining), OPERATOR_BPS, MINER_BPS);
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
        callId = reg.pay(modelId, rigId);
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
        try reg.pay(modelId, rigId) returns (uint256) { _reverted(true); } catch { _reverted(false); }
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
        try reg.pay(modelId, rigId) returns (uint256) { _reverted(true); } catch { _reverted(false); }
        require(wnvda.balanceOf(address(reg)) == 0, "nothing held");

        vm.prank(operator);
        reg.beat(rigId);
        require(reg.isServing(rigId), "fresh");
        vm.prank(caller);
        uint256 again = reg.pay(modelId, rigId);
        (,,, uint256 escrow,, bool served,) = reg.calls(again);
        require(escrow == PRICE && !served, "paid, unanswered");
    }

    function test_pay_does_not_answer() public {
        (uint256 modelId, uint256 rigId) = _listAndArm();
        uint256 callId = _pay(modelId, rigId);
        (,,, uint256 escrow, bytes32 answer, bool served, bool refunded) = reg.calls(callId);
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

        uint256 operatorAmount = (PRICE * OPERATOR_BPS) / 10000;
        require(wnvda.balanceOf(operator) == operatorAmount, "operator share");
        require(mining.pendingRewardPool() == PRICE - operatorAmount, "miner share");
        (,,, uint256 escrow, bytes32 answer, bool served,) = reg.calls(callId);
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
        AgentRegistry feeReg = new AgentRegistry(address(fee), address(feeMining), OPERATOR_BPS, MINER_BPS);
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
        uint256 callId = feeReg.pay(modelId, rigId);
        (,,, uint256 escrow,, bool served,) = feeReg.calls(callId);
        require(escrow == (PRICE * 9) / 10, "delta");
        require(!served, "unanswered");
    }

    function test_payment_must_be_the_mining_reward_token() public {
        try new AgentRegistry(address(deepfi), address(mining), OPERATOR_BPS, MINER_BPS) {
            _reverted(true);
        } catch {
            _reverted(false);
        }
        try new AgentRegistry(address(wnvda), address(mining), 10000, 0) {
            _reverted(true);
        } catch {
            _reverted(false);
        }
    }

    function test_renounce_is_the_only_admin_act() public {
        reg.renounceOwnership();
        require(reg.owner() == address(0), "renounced");
        try reg.renounceOwnership() { _reverted(true); } catch { _reverted(false); }
    }

    function test_registry_does_not_take_hype() public {
        vm.deal(address(this), 1 ether);
        (bool ok,) = address(reg).call{value: 1 ether}("");
        require(!ok, "no purchase path");
        require(address(reg).balance == 0, "empty");
    }
}
