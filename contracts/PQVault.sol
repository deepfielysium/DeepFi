// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IERC20Min {
    function transfer(address recipient, uint256 amount) external returns (bool);
}

/**
 * @title PQVault — proof-of-concept post-quantum treasury vault.
 * @notice Withdrawals are authorized by a Lamport one-time signature, not by an
 * EOA's ECDSA. Security rests on keccak256 preimage resistance. Shor's
 * algorithm does not apply. Grover lowers an ideal preimage search from 2^256
 * to about 2^128 oracle queries. That query count is not NIST category 1, and
 * this scheme is not SLH-DSA.
 *
 * Mechanics:
 * - The vault stores a commitment = keccak256(pubkeyBlob). A Lamport public
 *   key blob is 512 words: pub[i][b] = keccak(secret[i][b]) for i in 0..255.
 * - A signature reveals one secret per message bit; the vault checks
 *   keccak(sig[i]) == pub[i][bit_i] for all 256 bits.
 * - The signed message includes the next pubkey commitment so a spend can
 *   rotate. The live release did rotate. release() does not yet reject an
 *   empty or repeated next commitment, and the message has no chain id, so
 *   one-time use is not yet a hard check.
 *
 * Honest scope: one custody path for funds this vault holds. It does not make
 * the chain, the pool, miner locks, or EOAs quantum-resistant.
 */
contract PQVault {
    bytes32 public commitment;      // keccak256 of the CURRENT 512-word pubkey blob
    uint256 public spent;

    event Rotated(bytes32 indexed oldCommitment, bytes32 indexed newCommitment);
    event Released(address indexed token, address indexed to, uint256 amount);

    constructor(bytes32 _commitment) {
        require(_commitment != bytes32(0), "Empty commitment");
        commitment = _commitment;
    }

    /// @notice Release `amount` of `token` to `to`.
    /// @param pub  the full current pubkey blob: pub[2i+b] = keccak(secret[i][b])
    /// @param sig  the revealed secrets: sig[i] = secret[i][bit_i(msg)]
    /// @param nextCommitment  keccak256 of the NEXT key's pubkey blob
    function release(
        address token,
        address to,
        uint256 amount,
        bytes32 nextCommitment,
        bytes32[512] calldata pub,
        bytes32[256] calldata sig
    ) external {
        // The message binds the chain — a signature harvested on one network
        // can never release funds on a fork or twin deployment.
        bytes32 msgHash = keccak256(abi.encodePacked(block.chainid, address(this), token, to, amount, nextCommitment));

        // 1) The supplied pubkey must match the stored commitment.
        require(keccak256(abi.encodePacked(pub)) == commitment, "Wrong key");
        // An empty or repeated next commitment would brick or freeze the vault.
        require(nextCommitment != bytes32(0) && nextCommitment != commitment, "Bad next commitment");

        // 2) Lamport check: every revealed secret must hash to the pubkey
        //    half selected by that message bit. 256 keccaks — nothing else.
        unchecked {
            for (uint256 i = 0; i < 256; i++) {
                uint256 bit = (uint256(msgHash) >> i) & 1;
                require(keccak256(abi.encodePacked(sig[i])) == pub[2 * i + bit], "Bad sig");
            }
        }

        // 3) Store the declared next commitment, then transfer. A different
        //    next commitment retires this key. An equal or empty one does not.
        bytes32 old = commitment;
        commitment = nextCommitment;
        spent++;

        emit Rotated(old, nextCommitment);
        emit Released(token, to, amount);
        if (token == address(0)) {
            (bool ok,) = to.call{value: amount}("");
            require(ok, "Native transfer failed");
        } else {
            require(IERC20Min(token).transfer(to, amount), "Token transfer failed");
        }
    }

    receive() external payable {}
}
