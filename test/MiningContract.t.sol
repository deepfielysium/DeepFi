// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {MiningContract, IERC20} from "../contracts/MiningContract.sol";
import {DeepFiToken} from "../contracts/DeepFiToken.sol";

// Minimal cheatcode surface — no forge-std dependency.
interface Vm {
    function warp(uint256) external;
    function deal(address, uint256) external;
    function prank(address) external;
}
address constant HEVM = address(uint160(uint256(keccak256("hevm cheat code"))));

contract MockReward {
    string public constant name = "Wrapped NVDA";
    string public constant symbol = "wNVDAx";
    uint8 public constant decimals = 18;
    uint256 public totalSupply;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;
    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);

    function mint(address to, uint256 amount) external {
        totalSupply += amount;
        balanceOf[to] += amount;
        emit Transfer(address(0), to, amount);
    }
    function transfer(address to, uint256 amount) external virtual returns (bool) {
        require(balanceOf[msg.sender] >= amount, "bal");
        balanceOf[msg.sender] -= amount;
        balanceOf[to] += amount;
        emit Transfer(msg.sender, to, amount);
        return true;
    }
    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        emit Approval(msg.sender, spender, amount);
        return true;
    }
    function transferFrom(address from, address to, uint256 amount) external virtual returns (bool) {
        require(allowance[from][msg.sender] >= amount, "allowance");
        allowance[from][msg.sender] -= amount;
        require(balanceOf[from] >= amount, "bal");
        balanceOf[from] -= amount;
        balanceOf[to] += amount;
        emit Transfer(from, to, amount);
        return true;
    }
}

// Fee-on-transfer reward token — proves depositReward delta accounting.
contract MockFeeReward is MockReward {
    function transferFrom(address from, address to, uint256 amount) external override returns (bool) {
        require(allowance[from][msg.sender] >= amount, "allowance");
        allowance[from][msg.sender] -= amount;
        require(balanceOf[from] >= amount, "bal");
        balanceOf[from] -= amount;
        balanceOf[to] += (amount * 9) / 10; // 10% burned
        emit Transfer(from, to, (amount * 9) / 10);
        return true;
    }
}

// Pausable reward token — proves a failed keeper transfer can't stall settlement.
contract MockPausableReward is MockReward {
    bool public paused;
    function setPaused(bool p) external { paused = p; }
    function transfer(address to, uint256 amount) external override returns (bool) {
        require(!paused, "paused");
        require(balanceOf[msg.sender] >= amount, "bal");
        balanceOf[msg.sender] -= amount;
        balanceOf[to] += amount;
        emit Transfer(msg.sender, to, amount);
        return true;
    }
}

contract MiningContractTest {
    Vm vm = Vm(HEVM);
    DeepFiToken token;
    MockReward wnvda;
    MiningContract mining;
    address alice = address(0xA11CE);
    address bob = address(0xB0B);
    uint256 constant LOCK = 10_000 * 1e18;

    function setUp() public {
        token = new DeepFiToken();
        wnvda = new MockReward();
        mining = new MiningContract(address(token));
        token.transfer(alice, 1_000_000 * 1e18);
        token.transfer(bob, 1_000_000 * 1e18);
    }

    function _lock(address who, uint256 amount) internal {
        vm.prank(who);
        token.approve(address(mining), amount);
        vm.prank(who);
        mining.lock(amount);
    }

    // Measures advanceEpoch gas at 1 vs 201 active miners. The marginal cost
    // per miner is what bounds keeper spend; Elysium's block gas limit (2^50,
    // read from chain) means settlement can't brick — this pins the slope.
    function test_gas_advanceEpoch_scales_linearly() public {
        _lock(alice, LOCK);
        vm.warp(block.timestamp + 1 hours);
        uint256 g0 = gasleft();
        mining.advanceEpoch();
        uint256 one = g0 - gasleft();
        for (uint160 i = 1; i <= 200; i++) {
            address m = address(0x10000 + i);
            token.transfer(m, 1_000 * 1e18);
            _lock(m, 1_000 * 1e18);
        }
        vm.warp(block.timestamp + 1 hours);
        g0 = gasleft();
        mining.advanceEpoch();
        uint256 many = g0 - gasleft();
        uint256 perMiner = (many - one) / 200;
        emit log_gas(one, many, perMiner);
        assert(perMiner < 20_000);
    }
    event log_gas(uint256 oneMiner, uint256 miners201, uint256 perMiner);

    function test_rule_ramp_starts_at_5pct() public {
        _lock(alice, LOCK);
        vm.warp(block.timestamp + 1);
        uint256 p = mining.getMiningPower(alice);
        assert(p > 0 && p < LOCK / 10); // 5% floor, far below naive 1/21
    }

    function test_rule_full_power_after_21d() public {
        _lock(alice, LOCK);
        vm.warp(block.timestamp + 21 days);
        assertEq(mining.getMiningPower(alice), LOCK);
    }

    function test_rule_nothing_unlocks_before_day22() public {
        _lock(alice, LOCK);
        vm.warp(block.timestamp + 21 days + 12 hours);
        assertEq(mining.unlockedAmount(alice), 0);
    }

    function test_rule_unlock_10pct_per_day_after_commitment() public {
        _lock(alice, LOCK);
        vm.warp(block.timestamp + 22 days);
        assertEq(mining.unlockedAmount(alice), LOCK / 10);
        vm.warp(block.timestamp + 31 days);
        assertEq(mining.unlockedAmount(alice), LOCK);
    }

    function test_rule_topup_restarts_ramp() public {
        _lock(alice, LOCK);
        vm.warp(block.timestamp + 20 days);
        _lock(alice, LOCK);
        // ramp restarted: power is back near the 5% floor on the full amount
        uint256 p = mining.getMiningPower(alice);
        assert(p < LOCK * 2 / 10);
    }

    function test_rule_emergency_exit_forfeits_10pct() public {
        _lock(alice, LOCK);
        uint256 before_ = token.balanceOf(alice);
        vm.prank(alice);
        mining.emergencyExit();
        assertEq(token.balanceOf(alice) - before_, LOCK * 9 / 10);
        assertEq(mining.pendingDeepfiPool(), LOCK / 10); // penalty feeds the pool
    }

    function test_rule_epoch_claims_never_exceed_pool() public {
        _lock(alice, LOCK);
        _lock(bob, LOCK);
        wnvda.mint(address(this), 100 * 1e18);
        mining.setRewardToken(address(wnvda));
        wnvda.approve(address(mining), 100 * 1e18);
        mining.depositReward(100 * 1e18);
        vm.warp(block.timestamp + 1 days);
        vm.warp(block.timestamp + 1 hours);
        mining.advanceEpoch();
        vm.prank(alice);
        mining.claim(1);
        vm.prank(bob);
        mining.claim(1);
        // keeper 0.1% cut => epoch pool = 99.9 wNVDAx; alice+bob claims ≤ pool
        uint256 paid = wnvda.balanceOf(alice) + wnvda.balanceOf(bob);
        assert(paid <= 99.9 ether + 1); // +1 wei rounding headroom
        assert(paid > 0);
    }

    function test_rule_max_wallet_cap() public {
        token.transfer(alice, 25_000_000 * 1e18);
        vm.prank(alice);
        token.approve(address(mining), 21_000_000 * 1e18);
        vm.prank(alice);
        bool ok;
        try mining.lock(21_000_000 * 1e18) { ok = true; } catch { ok = false; }
        assert(!ok);
    }

    function test_rule_min_lock() public {
        vm.prank(alice);
        token.approve(address(mining), 500 * 1e18);
        vm.prank(alice);
        bool ok;
        try mining.lock(500 * 1e18) { ok = true; } catch { ok = false; }
        assert(!ok);
    }

    function test_rule_no_miners_carries_pools() public {
        wnvda.mint(address(this), 10 * 1e18);
        mining.setRewardToken(address(wnvda));
        wnvda.approve(address(mining), 10 * 1e18);
        mining.depositReward(10 * 1e18);
        vm.warp(block.timestamp + 1 hours);
        mining.advanceEpoch();
        // no miners -> pool carried, not finalized
        assertEq(mining.pendingRewardPool(), 10 * 1e18);
        (,,,,, bool fin) = mining.epochs(1);
        assert(!fin);
    }

    function test_rule_fee_token_pool_counts_received() public {
        MockFeeReward fee = new MockFeeReward();
        mining.setRewardToken(address(fee));
        fee.mint(address(this), 100 * 1e18);
        fee.approve(address(mining), 100 * 1e18);
        mining.depositReward(100 * 1e18);
        assertEq(mining.pendingRewardPool(), 90 * 1e18); // credited what arrived, not what was sent
    }

    function test_reward_token_set_once() public {
        mining.setRewardToken(address(wnvda));
        bool ok;
        try mining.setRewardToken(address(token)) { ok = true; } catch { ok = false; }
        assert(!ok);
    }

    function test_rule_reward_token_cannot_be_lock_token() public {
        bool ok;
        try mining.setRewardToken(address(token)) { ok = true; } catch { ok = false; }
        assert(!ok); // lock token as reward token would drain miners' stakes
    }

    function test_rule_paused_reward_token_carries_keeper_cut() public {
        MockPausableReward pr = new MockPausableReward();
        mining.setRewardToken(address(pr));
        _lock(alice, LOCK);
        pr.mint(address(this), 100 * 1e18);
        pr.approve(address(mining), 100 * 1e18);
        mining.depositReward(100 * 1e18);
        vm.warp(block.timestamp + 1 days);
        vm.warp(block.timestamp + 1 hours);

        pr.setPaused(true);
        mining.advanceEpoch(); // must NOT stall — settlement survives a dead token
        (,, uint256 rewardPool,,, bool fin) = mining.epochs(1);
        assert(fin);
        assertEq(mining.pendingRewardPool(), 0.1 * 1e18); // keeper cut carried
        assertEq(rewardPool, 99.9 * 1e18);                // epoch pool still finalized

        pr.setPaused(false);
        vm.prank(alice);
        mining.claim(1);
        assert(pr.balanceOf(alice) > 0);
    }

    function assertEq(uint256 a, uint256 b) internal pure {
        require(a == b, "assertEq failed");
    }
}
