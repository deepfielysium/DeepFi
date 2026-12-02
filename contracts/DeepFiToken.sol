// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title DeepFi Token (DeepFi)
 * @notice Native token for DeepFi - GPU yield for everyone, on Elysium.
 * Parameters from DeepFi Whitepaper:
 * - Total Supply: 1,000,000,000 (1B)
 * - Decimals: 18
 * - Symbol: DeepFi
 * - Name: DeepFi
 */
contract DeepFiToken {
    string public constant name = "DeepFi";
    string public constant symbol = "DeepFi";
    uint8 public constant decimals = 18;
    uint256 public constant totalSupply = 1_000_000_000 * 10**18; // 1 Billion

    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);

    constructor() {
        balanceOf[msg.sender] = totalSupply;
        emit Transfer(address(0), msg.sender, totalSupply);
    }

    function transfer(address recipient, uint256 amount) external returns (bool) {
        _transfer(msg.sender, recipient, amount);
        return true;
    }

    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        emit Approval(msg.sender, spender, amount);
        return true;
    }

    function transferFrom(address sender, address recipient, uint256 amount) external returns (bool) {
        uint256 currentAllowance = allowance[sender][msg.sender];
        if (currentAllowance != type(uint256).max) {
            require(currentAllowance >= amount, "ERC20: insufficient allowance");
            unchecked {
                allowance[sender][msg.sender] = currentAllowance - amount;
            }
        }
        _transfer(sender, recipient, amount);
        return true;
    }

    function _transfer(address sender, address recipient, uint256 amount) internal {
        require(sender != address(0), "ERC20: transfer from zero address");
        require(recipient != address(0), "ERC20: transfer to zero address");
        require(balanceOf[sender] >= amount, "ERC20: transfer amount exceeds balance");

        unchecked {
            balanceOf[sender] -= amount;
            balanceOf[recipient] += amount;
        }

        emit Transfer(sender, recipient, amount);
    }
}
