package com.inventory.management.dto.response;

import java.math.BigDecimal;

public record CreditAccountSummaryResponse(
        Long accountId,
        BigDecimal totalCreditIssued,
        BigDecimal totalCreditApplied,
        BigDecimal totalRefunded,
        BigDecimal availableCreditBalance
) {
}