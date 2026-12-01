package com.inventory.management.repository;

import java.math.BigDecimal;

public interface ProductInventorySummaryProjection {

    Long getTotalProducts();

    Long getActiveProducts();

    Long getInactiveProducts();

    Long getTotalStockQuantity();

    BigDecimal getTotalInventoryValue();

    Long getLowStockCount();

    Long getOutOfStockCount();
}
