package com.inventory.management.dto.response;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

public class DashboardSummaryResponse {

    private Long totalStockQuantity = 0L;
    private BigDecimal totalInventoryValue = BigDecimal.ZERO;
    private Long totalProducts = 0L;
    private Long inStockCount = 0L;
    private Long lowStockCount = 0L;
    private Long outOfStockCount = 0L;
    private BigDecimal salesTotal = BigDecimal.ZERO;
    private BigDecimal purchaseTotal = BigDecimal.ZERO;
    private List<TrendPoint> salesTrend = new ArrayList<>();
    private List<TrendPoint> purchaseTrend = new ArrayList<>();

    public DashboardSummaryResponse() {
    }

    public Long getTotalStockQuantity() {
        return totalStockQuantity;
    }

    public void setTotalStockQuantity(Long totalStockQuantity) {
        this.totalStockQuantity = totalStockQuantity;
    }

    public BigDecimal getTotalInventoryValue() {
        return totalInventoryValue;
    }

    public void setTotalInventoryValue(BigDecimal totalInventoryValue) {
        this.totalInventoryValue = totalInventoryValue;
    }

    public Long getTotalProducts() {
        return totalProducts;
    }

    public void setTotalProducts(Long totalProducts) {
        this.totalProducts = totalProducts;
    }

    public Long getInStockCount() {
        return inStockCount;
    }

    public void setInStockCount(Long inStockCount) {
        this.inStockCount = inStockCount;
    }

    public Long getLowStockCount() {
        return lowStockCount;
    }

    public void setLowStockCount(Long lowStockCount) {
        this.lowStockCount = lowStockCount;
    }

    public Long getOutOfStockCount() {
        return outOfStockCount;
    }

    public void setOutOfStockCount(Long outOfStockCount) {
        this.outOfStockCount = outOfStockCount;
    }

    public BigDecimal getSalesTotal() {
        return salesTotal;
    }

    public void setSalesTotal(BigDecimal salesTotal) {
        this.salesTotal = salesTotal;
    }

    public BigDecimal getPurchaseTotal() {
        return purchaseTotal;
    }

    public void setPurchaseTotal(BigDecimal purchaseTotal) {
        this.purchaseTotal = purchaseTotal;
    }

    public List<TrendPoint> getSalesTrend() {
        return salesTrend;
    }

    public void setSalesTrend(List<TrendPoint> salesTrend) {
        this.salesTrend = salesTrend;
    }

    public List<TrendPoint> getPurchaseTrend() {
        return purchaseTrend;
    }

    public void setPurchaseTrend(List<TrendPoint> purchaseTrend) {
        this.purchaseTrend = purchaseTrend;
    }

    public static class TrendPoint {

        private String period;
        private BigDecimal total;

        public TrendPoint() {
        }

        public TrendPoint(String period, BigDecimal total) {
            this.period = period;
            this.total = total;
        }

        public String getPeriod() {
            return period;
        }

        public void setPeriod(String period) {
            this.period = period;
        }

        public BigDecimal getTotal() {
            return total;
        }

        public void setTotal(BigDecimal total) {
            this.total = total;
        }
    }
}
