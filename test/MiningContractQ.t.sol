// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {MiningContractQ} from "../contracts/MiningContractQ.sol";
import {MiningContractV2} from "../contracts/MiningContractV2.sol";
import {DeepFiToken} from "../contracts/DeepFiToken.sol";

interface VmQ {
    function warp(uint256) external;
    function prank(address) external;
    function deal(address, uint256) external;
}
address constant HEVM_Q = address(uint160(uint256(keccak256("hevm cheat code"))));

contract MockRewardQ {
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;
    function mint(address to, uint256 amount) external { balanceOf[to] += amount; }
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
    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        require(allowance[from][msg.sender] >= amount, "allowance");
        allowance[from][msg.sender] -= amount;
        require(balanceOf[from] >= amount, "bal");
        balanceOf[from] -= amount;
        balanceOf[to] += amount;
        return true;
    }
}

/// Lock token that can refuse the return transfer after the lock has landed.
contract HoldTokenQ {
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;
    bool public reject;
    function setReject(bool on) external { reject = on; }
    function mint(address to, uint256 amount) external { balanceOf[to] += amount; }
    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        return true;
    }
    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        require(allowance[from][msg.sender] >= amount, "allowance");
        allowance[from][msg.sender] -= amount;
        require(balanceOf[from] >= amount, "bal");
        balanceOf[from] -= amount;
        balanceOf[to] += amount;
        return true;
    }
    function transfer(address to, uint256 amount) external returns (bool) {
        if (reject) return false;
        require(balanceOf[msg.sender] >= amount, "bal");
        balanceOf[msg.sender] -= amount;
        balanceOf[to] += amount;
        return true;
    }
}

contract MiningContractQTest {
    VmQ constant vm = VmQ(HEVM_Q);
    bytes32 constant SEED = keccak256("mining-q-seed");
    bytes32 constant SEED2 = keccak256("mining-q-next");
    bytes32 constant SEED3 = keccak256("mining-q-third");
    uint256 constant LOCK = 10_000 * 1e18;

    DeepFiToken token;
    MockRewardQ wnvda;
    MiningContractQ mining;
    address alice = address(0xA11CE);
    address attacker = address(0xBAD);

    function setUp() public {
        token = new DeepFiToken();
        wnvda = new MockRewardQ();
        mining = new MiningContractQ(address(token));
        token.transfer(alice, 1_000_000 * 1e18);
    }

    function _pub(bytes32 seed) internal pure returns (bytes32[512] memory pub) {
        for (uint256 i = 0; i < 256; i++) {
            for (uint256 b = 0; b < 2; b++) {
                bytes32 secret = keccak256(abi.encodePacked(seed, i, b));
                pub[2 * i + b] = keccak256(abi.encodePacked(secret));
            }
        }
    }

    function _sig(bytes32 seed, bytes32 msgHash) internal pure returns (bytes32[256] memory sig) {
        for (uint256 i = 0; i < 256; i++) {
            uint256 bit = (uint256(msgHash) >> i) & 1;
            sig[i] = keccak256(abi.encodePacked(seed, i, bit));
        }
    }

    function _commitment(bytes32 seed) internal pure returns (bytes32) {
        return keccak256(abi.encodePacked(_pub(seed)));
    }

    function _lock(address who, bytes32 seed) internal {
        vm.prank(who);
        token.approve(address(mining), LOCK);
        vm.prank(who);
        mining.lock(LOCK, _commitment(seed));
    }

    function _reverted(bool ok) internal pure {
        require(!ok, "expected revert");
    }

    function test_account_key_cannot_withdraw_the_lock() public {
        _lock(alice, SEED);
        vm.warp(block.timestamp + 31 days);
        bytes32 next = _commitment(SEED2);
        uint256 amount = mining.unlockedAmount(alice);
        require(amount == LOCK, "the schedule would allow it");
        bytes32 msgHash = mining.exitMessage(alice, mining.ACTION_WITHDRAW(), amount, next);
        bytes32[256] memory sig = _sig(SEED, msgHash);
        sig[0] = bytes32(uint256(sig[0]) ^ 1);
        vm.prank(alice);
        try mining.withdraw(alice, next, _pub(SEED), sig) { _reverted(true); } catch { _reverted(false); }
        (uint256 locked,,,) = mining.miners(alice);
        require(locked == LOCK, "lock stayed");
        require(mining.commitment(alice) == _commitment(SEED), "key stayed");
        require(token.balanceOf(alice) == 1_000_000 * 1e18 - LOCK, "tokens stayed");
    }

    function test_account_key_cannot_take_the_immediate_exit() public {
        _lock(alice, SEED);
        bytes32[512] memory pub = _pub(SEED);
        bytes32[256] memory sig;
        vm.prank(alice);
        try mining.emergencyExit(alice, _commitment(SEED2), pub, sig) { _reverted(true); } catch { _reverted(false); }
        (uint256 locked,,,) = mining.miners(alice);
        require(locked == LOCK, "lock stayed");
    }

    function test_a_submitted_signature_pays_the_miner() public {
        _lock(alice, SEED);
        uint256 start = block.timestamp;
        vm.warp(start + 22 days);
        uint256 amount = mining.unlockedAmount(alice);
        require(amount == LOCK / 10, "ten percent");
        bytes32 next = _commitment(SEED2);
        bytes32 msgHash = mining.exitMessage(alice, mining.ACTION_WITHDRAW(), amount, next);
        vm.prank(attacker);
        mining.withdraw(alice, next, _pub(SEED), _sig(SEED, msgHash));
        require(token.balanceOf(alice) == 1_000_000 * 1e18 - LOCK + amount, "miner received");
        require(token.balanceOf(attacker) == 0, "submitter received nothing");
        require(mining.commitment(alice) == next, "key rotated");
        (uint256 locked,,,) = mining.miners(alice);
        require(locked == LOCK - amount, "rest stays locked");
    }

    function test_one_key_signs_once() public {
        _lock(alice, SEED);
        uint256 start = block.timestamp;
        vm.warp(start + 22 days);
        bytes32 next = _commitment(SEED2);
        uint256 first = mining.unlockedAmount(alice);
        bytes32 msgHash = mining.exitMessage(alice, mining.ACTION_WITHDRAW(), first, next);
        mining.withdraw(alice, next, _pub(SEED), _sig(SEED, msgHash));

        vm.warp(start + 31 days);
        uint256 second = mining.unlockedAmount(alice);
        require(second == LOCK - first, "the rest");
        bytes32 again = mining.exitMessage(alice, mining.ACTION_WITHDRAW(), second, _commitment(SEED3));
        try mining.withdraw(alice, _commitment(SEED3), _pub(SEED), _sig(SEED, again)) {
            _reverted(true);
        } catch { _reverted(false); }
        mining.withdraw(alice, _commitment(SEED3), _pub(SEED2), _sig(SEED2, mining.exitMessage(alice, mining.ACTION_WITHDRAW(), second, _commitment(SEED3))));
        (uint256 locked,,,) = mining.miners(alice);
        require(locked == 0, "whole lock home");
        require(token.balanceOf(alice) == 1_000_000 * 1e18, "fully returned");
    }

    function test_a_withdraw_signature_is_not_an_exit() public {
        _lock(alice, SEED);
        vm.warp(block.timestamp + 22 days);
        uint256 amount = mining.unlockedAmount(alice);
        bytes32 next = _commitment(SEED2);
        bytes32 msgHash = mining.exitMessage(alice, mining.ACTION_WITHDRAW(), amount, next);
        try mining.emergencyExit(alice, next, _pub(SEED), _sig(SEED, msgHash)) { _reverted(true); } catch { _reverted(false); }
        require(mining.commitment(alice) == _commitment(SEED), "key stayed");
        (uint256 locked,,,) = mining.miners(alice);
        require(locked == LOCK, "lock stayed");
    }

    function test_empty_or_repeated_next_commitment_keeps_the_lock() public {
        _lock(alice, SEED);
        vm.warp(block.timestamp + 31 days);
        uint256 amount = mining.unlockedAmount(alice);
        bytes32 current = _commitment(SEED);
        bytes32 zeroHash = mining.exitMessage(alice, mining.ACTION_WITHDRAW(), amount, bytes32(0));
        try mining.withdraw(alice, bytes32(0), _pub(SEED), _sig(SEED, zeroHash)) { _reverted(true); } catch { _reverted(false); }
        bytes32 sameHash = mining.exitMessage(alice, mining.ACTION_WITHDRAW(), amount, current);
        try mining.withdraw(alice, current, _pub(SEED), _sig(SEED, sameHash)) { _reverted(true); } catch { _reverted(false); }
        require(mining.commitment(alice) == current, "key stayed");
        (uint256 locked,,,) = mining.miners(alice);
        require(locked == LOCK, "lock stayed");
    }

    function test_another_chain_id_does_not_open_the_lock() public {
        _lock(alice, SEED);
        vm.warp(block.timestamp + 31 days);
        uint256 amount = mining.unlockedAmount(alice);
        bytes32 next = _commitment(SEED2);
        bytes32 foreign = keccak256(abi.encodePacked(
            mining.DOMAIN(), uint256(1), address(mining), alice, mining.ACTION_WITHDRAW(), amount, next
        ));
        try mining.withdraw(alice, next, _pub(SEED), _sig(SEED, foreign)) { _reverted(true); } catch { _reverted(false); }
        require(mining.commitment(alice) == _commitment(SEED), "key stayed");
    }

    function test_nothing_unlocks_before_the_day_after_full_power() public {
        _lock(alice, SEED);
        uint256 start = block.timestamp;
        vm.warp(start + 21 days);
        require(mining.getMiningPower(alice) == LOCK, "full power");
        require(mining.unlockedAmount(alice) == 0, "still locked");
        vm.warp(start + 21 days + 12 hours);
        require(mining.unlockedAmount(alice) == 0, "still locked the same day");
        bytes32 next = _commitment(SEED2);
        try mining.withdraw(alice, next, _pub(SEED), _sig(SEED, mining.exitMessage(alice, mining.ACTION_WITHDRAW(), 0, next))) {
            _reverted(true);
        } catch { _reverted(false); }
        require(mining.commitment(alice) == _commitment(SEED), "unused key");
    }

    function test_immediate_exit_returns_ninety_percent_any_day() public {
        _lock(alice, SEED);
        bytes32 next = _commitment(SEED2);
        bytes32 msgHash = mining.exitMessage(alice, mining.ACTION_EXIT(), LOCK, next);
        uint256 beforeBal = token.balanceOf(alice);
        vm.prank(attacker);
        mining.emergencyExit(alice, next, _pub(SEED), _sig(SEED, msgHash));
        require(token.balanceOf(alice) - beforeBal == LOCK * 9 / 10, "ninety percent");
        require(token.balanceOf(attacker) == 0, "submitter received nothing");
        require(mining.pendingDeepfiPool() == LOCK / 10, "ten percent in the pool");
        require(mining.totalStaked() == 0, "stake cleared");
        (uint256 locked,,,) = mining.miners(alice);
        require(locked == 0, "no lock left");
    }

    function test_a_settled_claim_uses_the_account_key() public {
        _lock(alice, SEED);
        wnvda.mint(address(this), 100 * 1e18);
        mining.setRewardToken(address(wnvda));
        wnvda.approve(address(mining), 100 * 1e18);
        mining.depositReward(100 * 1e18);
        vm.warp(block.timestamp + 1 hours);
        mining.advanceEpoch();
        vm.warp(block.timestamp + 1 hours);
        mining.advanceEpoch();

        bytes32 next = _commitment(SEED2);
        mining.emergencyExit(alice, next, _pub(SEED), _sig(SEED, mining.exitMessage(alice, mining.ACTION_EXIT(), LOCK, next)));
        (uint256 locked,,,) = mining.miners(alice);
        require(locked == 0, "exited");
        vm.prank(attacker);
        try mining.claim(2) { _reverted(true); } catch { _reverted(false); }
        vm.prank(alice);
        mining.claim(2);
        require(wnvda.balanceOf(alice) > 99 * 1e18, "the settled claim pays after the exit");
        require(mining.commitment(alice) == next, "the claim did not rotate the key");
    }

    function test_a_top_up_cannot_replace_the_key() public {
        _lock(alice, SEED);
        vm.prank(alice);
        token.approve(address(mining), LOCK);
        vm.prank(alice);
        try mining.lock(LOCK, _commitment(SEED2)) { _reverted(true); } catch { _reverted(false); }
        require(mining.commitment(alice) == _commitment(SEED), "key stayed");
        require(mining.trancheCount(alice) == 1, "no second tranche");
        vm.prank(alice);
        mining.lock(LOCK, _commitment(SEED));
        require(mining.trancheCount(alice) == 2, "same key can lock again");
        require(mining.totalStaked() == LOCK * 2, "both tranches counted");
    }

    function test_a_failed_return_keeps_the_key() public {
        HoldTokenQ hold = new HoldTokenQ();
        MiningContractQ boxed = new MiningContractQ(address(hold));
        hold.mint(alice, LOCK);
        vm.prank(alice);
        hold.approve(address(boxed), LOCK);
        vm.prank(alice);
        boxed.lock(LOCK, _commitment(SEED));
        vm.warp(block.timestamp + 31 days);
        hold.setReject(true);
        bytes32 next = _commitment(SEED2);
        uint256 amount = boxed.unlockedAmount(alice);
        try boxed.withdraw(alice, next, _pub(SEED), _sig(SEED, boxed.exitMessage(alice, boxed.ACTION_WITHDRAW(), amount, next))) {
            _reverted(true);
        } catch { _reverted(false); }
        require(boxed.commitment(alice) == _commitment(SEED), "key stayed");
        require(hold.balanceOf(address(boxed)) == LOCK, "tokens stayed");
        require(hold.balanceOf(alice) == 0, "miner was not paid");
    }

    function test_a_live_mining_lock_stays_where_it_is() public {
        MiningContractV2 live = new MiningContractV2(address(token));
        token.transfer(alice, LOCK);
        vm.prank(alice);
        token.approve(address(live), LOCK);
        vm.prank(alice);
        live.lock(LOCK);
        uint256 liveStake = live.totalStaked();
        _lock(alice, SEED);
        require(live.totalStaked() == liveStake, "live stake untouched");
        (uint256 locked,,,) = live.miners(alice);
        require(locked == LOCK, "live lock untouched");
        (uint256 here,,,) = mining.miners(alice);
        require(here == LOCK, "new lock is its own");
    }

    function test_reward_token_is_set_once() public {
        mining.setRewardToken(address(wnvda));
        try mining.setRewardToken(address(token)) { _reverted(true); } catch { _reverted(false); }
        mining.renounceOwnership();
        require(mining.owner() == address(0), "renounced");
    }
}
