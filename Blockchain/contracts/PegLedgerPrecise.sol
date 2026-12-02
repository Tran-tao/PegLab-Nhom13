// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// Aggregate research ledger. Quantities use million tokens/USD with 12 decimal places.
/// An experiment operator submits off-chain quotes and model orders in chronological order.
contract PegLedgerPrecise {
    uint256 constant UNIT = 1e12;
    address public immutable operator;
    uint256 public immutable capPct;
    uint256 public supplyS;
    uint256 public supplyV = 100 * UNIT;
    uint256 public reserve;
    uint256 public day;
    event Settled(uint256 indexed day, uint256 buyback, uint256 redemption, uint256 minted, uint256 reserveAfter);

    constructor(uint256 s, uint256 r, uint256 cap) {
        require(s > 0 && cap >= 5 && cap <= 100, "bad initialization");
        operator = msg.sender;
        supplyS = s;
        reserve = r;
        capPct = cap;
    }

    function settle(uint256 nextDay, uint256 buyback, uint256 redemption, uint256 pS, uint256 pV) external {
        require(msg.sender == operator, "operator only");
        require(nextDay == day + 1, "day out of order");
        require(pS <= UNIT && pV > 0, "invalid quote");
        require(redemption == 0 || pS < 998 * UNIT / 1000, "redemption at peg");
        uint256 burn = buyback + redemption;
        require(burn <= supplyS * capPct / 100, "daily cap");
        uint256 executionPrice = pS < 15 * UNIT / 100 ? 15 * UNIT / 100 : pS;
        uint256 cost = buyback * executionPrice / UNIT;
        require(cost <= reserve, "reserve balance");
        uint256 minted = redemption * UNIT / pV;
        supplyS -= burn;
        supplyV += minted;
        reserve -= cost;
        day = nextDay;
        emit Settled(day, buyback, redemption, minted, reserve);
    }
}
