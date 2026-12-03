// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {PQVault, IERC20Min} from "../contracts/PQVault.sol";
import {DeepFiToken} from "../contracts/DeepFiToken.sol";

// Minimal cheatcode surface — no forge-std dependency.
interface VmPQ {
    function prank(address) external;
}
address constant HEVM_PQ = address(uint160(uint256(keccak256("hevm cheat code"))));

// Deterministic Lamport key material: secret[i][b] = keccak(seed, i, b).
// Nothing here needs a real RNG — the PoC measures on-chain verification.
contract PQVaultTest {
    VmPQ constant vm = VmPQ(HEVM_PQ);
    bytes32 constant SEED = keccak256("pq-vault-test-seed");
    bytes32 constant SEED2 = keccak256("pq-vault-next-seed");

    DeepFiToken token;
    PQVault vault;

    function setUp() public {
        token = new DeepFiToken();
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

    // Proof 1: a correct Lamport signature releases funds — and we measure gas.
    function test_release_with_valid_sig() public {
        vault = new PQVault(_commitment(SEED));
        token.transfer(address(vault), 1000 * 1e18);

        bytes32 next = _commitment(SEED2);
        address to = address(0xCAFE);
        bytes32 msgHash = keccak256(abi.encodePacked(block.chainid, address(vault), address(token), to, uint256(500 * 1e18), next));

        uint256 g0 = gasleft();
        vault.release(address(token), to, 500 * 1e18, next, _pub(SEED), _sig(SEED, msgHash));
        uint256 gasUsed = g0 - gasleft();
        emit log_gas(gasUsed);

        assertEq(token.balanceOf(to), 500 * 1e18);
        assertEq(vault.commitment(), next);
        assertEq(vault.spent(), 1);
    }
    event log_gas(uint256 gasUsed);

    // Proof 2: a flipped signature bit fails — ECDSA can't help you here, only
    // the real preimages work.
    function test_wrong_sig_reverts() public {
        vault = new PQVault(_commitment(SEED));
        token.transfer(address(vault), 1000 * 1e18);
        bytes32 next = _commitment(SEED2);
        address to = address(0xCAFE);
        bytes32 msgHash = keccak256(abi.encodePacked(block.chainid, address(vault), address(token), to, uint256(500 * 1e18), next));
        bytes32[256] memory sig = _sig(SEED, msgHash);
        sig[7] = bytes32(uint256(sig[7]) ^ 1); // corrupt one revealed secret
        bool ok;
        try vault.release(address(token), to, 500 * 1e18, next, _pub(SEED), sig) { ok = true; } catch { ok = false; }
        assert(!ok);
    }

    // Proof 3: one-time by construction — after rotation the old key is dead
    // even though all its secrets were revealed on-chain.
    function test_key_cannot_be_reused() public {
        vault = new PQVault(_commitment(SEED));
        token.transfer(address(vault), 1000 * 1e18);
        bytes32 next = _commitment(SEED2);
        address to = address(0xCAFE);
        bytes32 m1 = keccak256(abi.encodePacked(block.chainid, address(vault), address(token), to, uint256(500 * 1e18), next));
        vault.release(address(token), to, 500 * 1e18, next, _pub(SEED), _sig(SEED, m1));

        // replay the SAME valid signature for another spend
        bytes32 m2 = keccak256(abi.encodePacked(block.chainid, address(vault), address(token), to, uint256(400 * 1e18), _commitment(bytes32(uint256(3)))));
        bool ok;
        try vault.release(address(token), to, uint256(400 * 1e18), _commitment(bytes32(uint256(3))), _pub(SEED), _sig(SEED, m2)) { ok = true; } catch { ok = false; }
        assert(!ok); // commitment rotated — old pub fails "Wrong key"
    }

    // Proof 4 — the Q-Day simulation: every EOA is compromised. An attacker
    // watches the mempool, copies the full signature calldata, and front-runs.
    // The signed message binds `to` + `amount`, so the stolen calldata can only
    // deliver funds to the LEGITIMATE destination — msg.sender is irrelevant.
    function test_frontrun_cannot_redirect() public {
        vault = new PQVault(_commitment(SEED));
        token.transfer(address(vault), 1000 * 1e18);
        bytes32 next = _commitment(SEED2);
        address to = address(0xCAFE);
        address attackerEOA = address(0xBAD);
        bytes32 msgHash = keccak256(abi.encodePacked(block.chainid, address(vault), address(token), to, uint256(500 * 1e18), next));
        bytes32[512] memory pub = _pub(SEED);
        bytes32[256] memory sig = _sig(SEED, msgHash);

        // Attacker relays the copied calldata from their own (forged) EOA.
        vm.prank(attackerEOA);
        vault.release(address(token), to, 500 * 1e18, next, pub, sig);

        // Funds went to the signed destination, not to the attacker.
        assertEq(token.balanceOf(to), 500 * 1e18);
        assertEq(token.balanceOf(attackerEOA), 0);
    }

    // An empty rotation target would brick the vault forever — rejected.
    function test_zero_commitment_reverts() public {
        vault = new PQVault(_commitment(SEED));
        token.transfer(address(vault), 1000 * 1e18);
        bytes32 msgHash = keccak256(abi.encodePacked(block.chainid, address(vault), address(token), address(0xCAFE), uint256(500 * 1e18), bytes32(0)));
        bool ok;
        try vault.release(address(token), address(0xCAFE), 500 * 1e18, bytes32(0), _pub(SEED), _sig(SEED, msgHash)) { ok = true; } catch { ok = false; }
        assert(!ok);
    }

    // Rotating to the SAME commitment lets the just-revealed secrets keep
    // signing — the vault would accept replays. Rejected.
    function test_repeated_commitment_reverts() public {
        bytes32 c = _commitment(SEED);
        vault = new PQVault(c);
        token.transfer(address(vault), 1000 * 1e18);
        bytes32 msgHash = keccak256(abi.encodePacked(block.chainid, address(vault), address(token), address(0xCAFE), uint256(500 * 1e18), c));
        bool ok;
        try vault.release(address(token), address(0xCAFE), 500 * 1e18, c, _pub(SEED), _sig(SEED, msgHash)) { ok = true; } catch { ok = false; }
        assert(!ok);
    }

    // The message binds block.chainid — a signature valid on Elysium is
    // garbage on any fork/twin deployment, and vice versa. We sign a hash
    // computed for a DIFFERENT chain id; the contract uses the real one.
    function test_wrong_chainid_sig_reverts() public {
        vault = new PQVault(_commitment(SEED));
        token.transfer(address(vault), 1000 * 1e18);
        bytes32 next = _commitment(SEED2);
        address to = address(0xCAFE);
        bytes32 wrongHash = keccak256(abi.encodePacked(uint256(99902), address(vault), address(token), to, uint256(500 * 1e18), next));
        bool ok;
        try vault.release(address(token), to, 500 * 1e18, next, _pub(SEED), _sig(SEED, wrongHash)) { ok = true; } catch { ok = false; }
        assert(!ok);
    }

    function assertEq(uint256 a, uint256 b) internal pure { require(a == b, "assertEq"); }
    function assertEq(bytes32 a, bytes32 b) internal pure { require(a == b, "assertEq32"); }
}
