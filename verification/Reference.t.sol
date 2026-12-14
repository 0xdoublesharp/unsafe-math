// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import {UnsafeMath, U256, I256} from '@0xdoublesharp/unsafe-math/contracts/UnsafeMath.sol';
import {TestConversions} from '@0xdoublesharp/unsafe-math/contracts/test/TestConversions.sol';
import {inputs} from './Inputs.sol';

contract ReferenceTest {
    using UnsafeMath for uint256;
    using UnsafeMath for U256;
    using UnsafeMath for I256;

    event log_bytes(bytes);

    function arithmetic(uint256 x, uint256 y) private pure returns (bytes memory) {
        I256 a = x.asI256();
        I256 b = y.asI256();
        return bytes.concat(
            abi.encode(x, y, x.add(y), x.sub(y), x.mul(y)),
            abi.encode(x.inc(), x.dec(), x.exp(y)),
            abi.encode(a + b, a - b, a * b, a.inc(), a.dec()),
            abi.encode(x.div(y), x.mod(y), a / b, a % b)
        );
    }

    function logic(uint256 x, uint256 y) private pure returns (bytes memory) {
        U256 u = x.asU256();
        U256 v = y.asU256();
        I256 a = x.asI256();
        I256 b = y.asI256();
        return bytes.concat(
            abi.encode(u.and(y), u.or(y), u.xor(y), u.not()),
            abi.encode(u == v, u != v, u < v, u <= v, u > v, u >= v),
            abi.encode(a < b, a <= b, a > b, a >= b),
            abi.encode(u.lshift(y), u.rshift(v))
        );
    }

    function test_Reference() public {
        TestConversions conversions = new TestConversions();
        uint256[2][] memory pairs = inputs();
        for (uint256 i; i < pairs.length; ++i) {
            uint256 x = pairs[i][0];
            uint256 y = pairs[i][1];
            // Static ABI values and fixed arrays give exactly 97 words per pair.
            emit log_bytes(bytes.concat(
                    arithmetic(x, y),
                    logic(x, y),
                    abi.encode(conversions.u256ToUints(x.asU256()), conversions.i256ToInts(x.asI256()))
                ));
        }
    }
}
