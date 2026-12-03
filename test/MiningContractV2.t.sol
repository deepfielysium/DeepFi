// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {MiningContractV2, IERC20} from "../contracts/MiningContractV2.sol";
import {DeepFiToken} from "../contracts/DeepFiToken.sol";

// Minimal cheatcode surface — no forge-std dependency.
interface VmV2 {
    function warp(uint256) external;
    function deal(address, uint256) external;
    function prank(address) external;
}
address constant HEVM_V2 = address(uint160(uint256(keccak256("hevm cheat code"))));

contract MockRewardV2 {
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

contract MockFeeRewardV2 is MockRewardV2 {
    function transferFrom(address from, address to, uint256 amount) external override returns (bool) {
        require(allowance[from][msg.sender] >= amount, "allowance");
        allowance[from][msg.sender] -= amount;
        require(balanceOf[from] >= amount, "bal");
        balanceOf[from] -= amount;
        balanceOf[to] += (amount * 9) / 10;
        emit Transfer(from, to, (amount * 9) / 10);
        return true;
    }
}

contract MockPausableRewardV2 is MockRewardV2 {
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

contract MiningContractV2Test {
    VmV2 vm = VmV2(HEVM_V2);
    DeepFiToken token;
    MockRewardV2 wnvda;
    MiningContractV2 mining;
    address alice = address(0xA11CE);
    address bob = address(0xB0B);
    uint256 constant LOCK = 10_000 * 1e18;

    function setUp() public {
        token = new DeepFiToken();
        wnvda = new MockRewardV2();
        mining = new MiningContractV2(address(token));
        token.transfer(alice, 1_000_000 * 1e18);
        token.transfer(bob, 1_000_000 * 1e18);
    }

    function _lock(address who, uint256 amount) internal {
        vm.prank(who);
        token.approve(address(mining), amount);
        vm.prank(who);
        mining.lock(amount);
    }

    // ===== V2 CORE FIXES =====

    // The v1 whale-snipe is dead: locking 1s before settle contributes zero
    // power to that epoch — the honest miner takes ~everything.
    // (Strict bound: a tranche earns only when OLDER than one epoch at the
    // epoch end, so epoch 1 always carries — miners are born inside it.)
    function test_v2_whale_snipe_dead() public {
        address whale = address(0xB6FFA1E);
        _lock(alice, LOCK);
        wnvda.mint(address(this), 100 * 1e18);
        mining.setRewardToken(address(wnvda));
        wnvda.approve(address(mining), 100 * 1e18);
        mining.depositReward(100 * 1e18);

        token.transfer(whale, 20_000_000 * 1e18);
        vm.warp(block.timestamp + 1 hours);
        mining.advanceEpoch(); // epoch 1 carries: alice's tranche is exactly 1h old at its end
        vm.warp(block.timestamp + 1 hours - 1); // whale arrives 1s before end
        _lock(whale, 20_000_000 * 1e18);
        vm.warp(block.timestamp + 1);
        mining.advanceEpoch();

        // Whale earned nothing from epoch 2 — claim must revert.
        vm.prank(whale);
        bool ok;
        try mining.claim(2) { ok = true; } catch { ok = false; }
        assert(!ok);

        vm.prank(alice);
        mining.claim(2);
        assert(wnvda.balanceOf(alice) > 99 * 1e18); // honest miner ~all of it
    }

    // v1 forfeited every pending claim on top-up. v2 keeps tranche 1's power —
    // the pending epoch stays claimable, and because the weight is FROZEN at
    // settle the top-up provably cannot change the settled share.
    function test_v2_topup_keeps_pending_claim() public {
        _lock(alice, LOCK);
        wnvda.mint(address(this), 100 * 1e18);
        mining.setRewardToken(address(wnvda));
        wnvda.approve(address(mining), 100 * 1e18);
        mining.depositReward(100 * 1e18);
        vm.warp(block.timestamp + 1 hours);
        mining.advanceEpoch(); // epoch 1 carries
        vm.warp(block.timestamp + 1 hours);
        mining.advanceEpoch(); // epoch 2: alice's tranche is ~2h old — weight frozen in

        _lock(alice, LOCK); // top-up after settle: cannot touch the frozen share
        vm.prank(alice);
        mining.claim(2);
        assert(wnvda.balanceOf(alice) > 99 * 1e18);
    }

    // Exact boundary: age == EPOCH_DURATION at epoch end earns ZERO;
    // age == EPOCH_DURATION + 1 earns the 5% floor.
    function test_v2_sniper_bound_exact() public {
        _lock(alice, LOCK);
        uint256 born = block.timestamp;
        assertEq(mining.getMiningPowerAt(alice, born + 1 hours), 0);
        assert(mining.getMiningPowerAt(alice, born + 1 hours + 1) > 0);
        assert(mining.getMiningPowerAt(alice, born + 1 hours + 1) < LOCK / 10);
    }

    // Settled rewards survive a full withdraw: the weight was frozen at
    // settle, so no live lock is needed at claim time.
    function test_v2_claim_after_full_withdraw() public {
        _lock(alice, LOCK);
        wnvda.mint(address(this), 100 * 1e18);
        mining.setRewardToken(address(wnvda));
        wnvda.approve(address(mining), 100 * 1e18);
        mining.depositReward(100 * 1e18);
        vm.warp(block.timestamp + 1 hours);
        mining.advanceEpoch(); // carry
        vm.warp(block.timestamp + 1 hours);
        mining.advanceEpoch(); // epoch 2 finalized, alice's weight stored

        vm.warp(block.timestamp + 31 days); // fully unlocked
        vm.prank(alice);
        mining.withdraw();
        (uint256 locked,,,) = mining.miners(alice);
        assertEq(locked, 0); // nothing left locked — claim must still pay

        vm.prank(alice);
        mining.claim(2);
        assert(wnvda.balanceOf(alice) > 99 * 1e18);
    }

    // Zero power inside the first epoch — no floor for fresh tranches.
    function test_v2_no_power_before_one_epoch() public {
        _lock(alice, LOCK);
        vm.warp(block.timestamp + 1);
        assertEq(mining.getMiningPower(alice), 0);
        vm.warp(block.timestamp + 59 minutes);
        assertEq(mining.getMiningPower(alice), 0);
        vm.warp(block.timestamp + 1 minutes);
        assert(mining.getMiningPower(alice) > 0); // 5% floor from epoch boundary
        assert(mining.getMiningPower(alice) < LOCK / 10);
    }

    // Tranches ramp independently: a top-up near maturity doesn't reset the
    // old tranche — power ≈ old tranche's ramp, new tranche still 0.
    function test_v2_tranches_ramp_independently() public {
        _lock(alice, LOCK);
        vm.warp(block.timestamp + 20 days);
        uint256 pBefore = mining.getMiningPower(alice);
        _lock(alice, LOCK); // tranche 2 — fresh clock
        uint256 pAfter = mining.getMiningPower(alice);
        // old tranche keeps ~95% power; new tranche is 0 (younger than 1h)
        assert(pAfter >= pBefore && pAfter < pBefore + LOCK / 10);
        assertEq(mining.trancheCount(alice), 2);

        vm.warp(block.timestamp + 1 hours + 1);
        assert(mining.getMiningPower(alice) > pAfter); // tranche 2 floors in past the boundary
    }

    // Snipe window is fully closed: a whale lock can never take the epoch it
    // was created in — but DO note what still works: after one epoch, the
    // floor applies (persistent dominance is proportional staking by design).
    function test_v2_whale_floor_after_one_epoch() public {
        address whale = address(0xB6FFA1E);
        _lock(alice, LOCK);
        token.transfer(whale, 20_000_000 * 1e18);
        _lock(whale, 20_000_000 * 1e18);
        vm.warp(block.timestamp + 1 hours + 1);
        uint256 wp = mining.getMiningPower(whale);
        assert(wp > 999_000 * 1e18); // ~1M floor power on 20M — dominance stays
        assert(mining.getMiningPower(alice) < 1_000 * 1e18);
    }

    // ===== V1 RULES, PORTED =====

    function test_v2_full_power_after_21d() public {
        _lock(alice, LOCK);
        vm.warp(block.timestamp + 21 days);
        assertEq(mining.getMiningPower(alice), LOCK);
    }

    function test_v2_nothing_unlocks_before_day22() public {
        _lock(alice, LOCK);
        vm.warp(block.timestamp + 21 days + 12 hours);
        assertEq(mining.unlockedAmount(alice), 0);
    }

    function test_v2_unlock_10pct_per_day_after_commitment() public {
        _lock(alice, LOCK);
        vm.warp(block.timestamp + 22 days);
        assertEq(mining.unlockedAmount(alice), LOCK / 10);
        vm.warp(block.timestamp + 31 days);
        assertEq(mining.unlockedAmount(alice), LOCK);
    }

    function test_v2_emergency_exit_forfeits_10pct() public {
        _lock(alice, LOCK);
        uint256 before_ = token.balanceOf(alice);
        vm.prank(alice);
        mining.emergencyExit();
        assertEq(token.balanceOf(alice) - before_, LOCK * 9 / 10);
        assertEq(mining.pendingDeepfiPool(), LOCK / 10);
    }

    function test_v2_epoch_claims_never_exceed_pool() public {
        _lock(alice, LOCK);
        _lock(bob, LOCK);
        wnvda.mint(address(this), 100 * 1e18);
        mining.setRewardToken(address(wnvda));
        wnvda.approve(address(mining), 100 * 1e18);
        mining.depositReward(100 * 1e18);
        vm.warp(block.timestamp + 1 hours);
        mining.advanceEpoch(); // carry — both tranches born inside epoch 1
        vm.warp(block.timestamp + 1 hours);
        mining.advanceEpoch(); // epoch 2 finalized
        vm.prank(alice);
        mining.claim(2);
        vm.prank(bob);
        mining.claim(2);
        uint256 paid = wnvda.balanceOf(alice) + wnvda.balanceOf(bob);
        assert(paid <= 99.9 ether + 1);
        assert(paid > 0);
    }

    function test_v2_max_wallet_cap() public {
        token.transfer(alice, 25_000_000 * 1e18);
        vm.prank(alice);
        token.approve(address(mining), 21_000_000 * 1e18);
        vm.prank(alice);
        bool ok;
        try mining.lock(21_000_000 * 1e18) { ok = true; } catch { ok = false; }
        assert(!ok);
    }

    function test_v2_min_lock() public {
        vm.prank(alice);
        token.approve(address(mining), 500 * 1e18);
        vm.prank(alice);
        bool ok;
        try mining.lock(500 * 1e18) { ok = true; } catch { ok = false; }
        assert(!ok);
    }

    function test_v2_no_miners_carries_pools() public {
        wnvda.mint(address(this), 10 * 1e18);
        mining.setRewardToken(address(wnvda));
        wnvda.approve(address(mining), 10 * 1e18);
        mining.depositReward(10 * 1e18);
        vm.warp(block.timestamp + 1 hours);
        mining.advanceEpoch();
        assertEq(mining.pendingRewardPool(), 10 * 1e18);
        (,,,,, bool fin) = mining.epochs(1);
        assert(!fin);
    }

    function test_v2_fee_token_pool_counts_received() public {
        MockFeeRewardV2 fee = new MockFeeRewardV2();
        mining.setRewardToken(address(fee));
        fee.mint(address(this), 100 * 1e18);
        fee.approve(address(mining), 100 * 1e18);
        mining.depositReward(100 * 1e18);
        assertEq(mining.pendingRewardPool(), 90 * 1e18);
    }

    function test_v2_reward_token_set_once() public {
        mining.setRewardToken(address(wnvda));
        bool ok;
        try mining.setRewardToken(address(token)) { ok = true; } catch { ok = false; }
        assert(!ok);
    }

    function test_v2_reward_token_cannot_be_lock_token() public {
        bool ok;
        try mining.setRewardToken(address(token)) { ok = true; } catch { ok = false; }
        assert(!ok);
    }

    function test_v2_paused_reward_token_carries_keeper_cut() public {
        MockPausableRewardV2 pr = new MockPausableRewardV2();
        mining.setRewardToken(address(pr));
        _lock(alice, LOCK);
        pr.mint(address(this), 100 * 1e18);
        pr.approve(address(mining), 100 * 1e18);
        mining.depositReward(100 * 1e18);
        vm.warp(block.timestamp + 1 days);
        vm.warp(block.timestamp + 1 hours);

        pr.setPaused(true);
        vm.warp(block.timestamp + 1 hours);
        mining.advanceEpoch(); // carry — alice's tranche is exactly 1h old at end
        vm.warp(block.timestamp + 1 hours);
        mining.advanceEpoch(); // epoch 2 finalized while reward token paused
        (,, uint256 rewardPool,,, bool fin) = mining.epochs(2);
        assert(fin);
        assertEq(mining.pendingRewardPool(), 0.1 * 1e18);
        assertEq(rewardPool, 99.9 * 1e18);

        pr.setPaused(false);
        vm.prank(alice);
        mining.claim(2);
        assert(pr.balanceOf(alice) > 0);
    }

    // v1-compatible miners() aggregated view: sums across tranches.
    function test_v2_miners_view_aggregates() public {
        _lock(alice, LOCK);
        vm.warp(block.timestamp + 1 hours);
        _lock(alice, LOCK * 2);
        (uint256 locked, uint256 orig, uint256 start_, uint256 wd) = mining.miners(alice);
        assertEq(locked, LOCK * 3);
        assertEq(orig, LOCK * 3);
        assert(start_ > 0);
        assertEq(wd, 0);
    }

    // Withdraw across multiple tranches with different maturities.
    function test_v2_withdraw_across_tranches() public {
        _lock(alice, LOCK);
        vm.warp(block.timestamp + 10 days);
        _lock(alice, LOCK);
        vm.warp(block.timestamp + 21 days); // tranche1 at 31d, tranche2 at 21d
        uint256 unlocked = mining.unlockedAmount(alice);
        assertEq(unlocked, LOCK); // only tranche1 fully unlocked
        vm.prank(alice);
        mining.withdraw();
        (uint256 locked,,,) = mining.miners(alice);
        assertEq(locked, LOCK); // tranche2 still locked
    }

    // Tranche cap: the 33rd lock REVERTS — merging would give the new tokens
    // the youngest tranche's clock and make them instantly mature.
    function test_v2_tranche_cap_reverts() public {
        token.transfer(alice, 100_000 * 1e18);
        vm.prank(alice);
        token.approve(address(mining), 100_000 * 1e18);
        for (uint256 i = 0; i < 32; i++) {
            vm.prank(alice);
            mining.lock(1_000 * 1e18);
        }
        assertEq(mining.trancheCount(alice), 32);
        vm.warp(block.timestamp + 31 days); // mature tranches — a merge would be free liquidity
        vm.prank(alice);
        bool ok;
        try mining.lock(1_000 * 1e18) { ok = true; } catch { ok = false; }
        assert(!ok);
        (uint256 locked,,,) = mining.miners(alice);
        assertEq(locked, 32_000 * 1e18); // nothing merged
    }

    // Fee-on-transfer lock token: the contract credits what ARRIVED, never
    // the requested amount — recorded principal can never exceed the balance.
    function test_v2_fee_on_transfer_lock_credits_delta() public {
        MockFeeLock feeToken = new MockFeeLock();
        MiningContractV2 feeMining = new MiningContractV2(address(feeToken));
        feeToken.mint(alice, 100_000 * 1e18);
        vm.prank(alice);
        feeToken.approve(address(feeMining), 10_000 * 1e18);
        vm.prank(alice);
        feeMining.lock(10_000 * 1e18); // 10% tax → 9,000 arrives

        assertEq(feeMining.totalStaked(), 9_000 * 1e18);
        assertEq(feeToken.balanceOf(address(feeMining)), 9_000 * 1e18);
        (uint256 locked,,,) = feeMining.miners(alice);
        assertEq(locked, 9_000 * 1e18);

        // received < MIN_LOCK must revert (1000 locked → 900 arrives)
        vm.prank(alice);
        bool ok;
        try feeMining.lock(1_000 * 1e18) { ok = true; } catch { ok = false; }
        assert(!ok);
    }

    // v1's drain is dead: all state (epoch write, pending zeroing, epoch roll)
    // commits before the keeper sends. A re-entrant settle reverts on the
    // duration check — the attacker receives exactly one honest keeper cut.
    function test_v2_reentrant_settle_dead() public {
        _lock(alice, LOCK);
        wnvda.mint(address(this), 100 * 1e18);
        mining.setRewardToken(address(wnvda));
        wnvda.approve(address(mining), 100 * 1e18);
        mining.depositReward(100 * 1e18);
        token.approve(address(mining), 1000 * 1e18);
        mining.depositRevenue{value: 1 ether}(1000 * 1e18); // arm the native path
        vm.warp(block.timestamp + 1 hours);
        mining.advanceEpoch(); // epoch 1 carries — tranche is exactly 1h old at its end
        vm.warp(block.timestamp + 1 hours);

        ReentererV2 atk = new ReentererV2(mining);
        atk.attack{gas: 30_000_000}();

        assertEq(address(atk).balance, (1 ether * 10) / 10000);     // exactly the keeper tip
        assert(atk.depth() <= 1);                                   // no successful re-entry
        assertEq(wnvda.balanceOf(address(atk)), (100 ether * 10) / 10000);
        assertEq(token.balanceOf(address(atk)), (1000 ether * 10) / 10000);
        // Pools went to the epoch, not the attacker:
        (, , uint256 rewardPool, , , ) = mining.epochs(2);
        assertEq(rewardPool, (100 ether * 9990) / 10000);
    }

    function assertEq(uint256 a, uint256 b) internal pure {
        require(a == b, "assertEq failed");
    }
}

// Fee-on-transfer LOCK token — proves lock() credits the arrived delta.
contract MockFeeLock is MockRewardV2 {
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

contract ReentererV2 {
    MiningContractV2 m; uint256 public depth;
    constructor(MiningContractV2 _m) { m = _m; }
    function attack() external { m.advanceEpoch(); }
    receive() external payable {
        depth++;
        try m.advanceEpoch() { } catch { }
    }
}
