package com.inventory.management.repository;

import java.math.BigDecimal;

/**
 * Read-only projection for the combined Dashboard SQL query.
 */
public interface DashboardDataRowProjection {

    String getRowType();

    String getPeriod();

    Long getTotalStockQuantity();

    BigDecimal getTotalInventoryValue();

    Long getTotalProducts();

    Long getInStockCount();

    Long getLowStockCount();

    Long getOutOfStockCount();

    BigDecimal getAmount();
}
