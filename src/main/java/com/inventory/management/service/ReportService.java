
package com.inventory.management.service;

import com.inventory.management.entity.*;
import com.inventory.management.enums.PurchaseStatus;
import com.inventory.management.enums.SalesStatus;
import com.inventory.management.repository.*;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.*;

@Service
@Transactional(readOnly = true)
public class ReportService {

    private final SalesRepository salesRepository;
    private final PurchaseRepository purchaseRepository;
    private final ProductRepository productRepository;

    public ReportService(
            SalesRepository salesRepository,
            PurchaseRepository purchaseRepository,
            ProductRepository productRepository) {

        this.salesRepository = salesRepository;
        this.purchaseRepository = purchaseRepository;
        this.productRepository = productRepository;
    }

    // DATE VALIDATION

    private LocalDateTime getStartDate(LocalDate date) {
        return date.atStartOfDay();
    }

    private LocalDateTime getEndDate(LocalDate date) {
        return date.plusDays(1).atStartOfDay();
    }

    private void validateDates(LocalDate startDate, LocalDate endDate) {

        if (startDate == null || endDate == null) {
            throw new IllegalArgumentException(
                    "Start date and end date are required");
        }

        if (startDate.isAfter(endDate)) {
            throw new IllegalArgumentException(
                    "Start date cannot be after end date");
        }
    }

    private List<Sales> getCompletedSales(
            LocalDate startDate,
            LocalDate endDate) {

        validateDates(startDate, endDate);

        return salesRepository
                .findByStatusAndSalesDateBetweenOrderBySalesDateAsc(
                        SalesStatus.COMPLETED,
                        getStartDate(startDate),
                        getEndDate(endDate)
                );
    }

    private List<Purchase> getValidPurchases(
            LocalDate startDate,
            LocalDate endDate) {

        validateDates(startDate, endDate);

        return purchaseRepository
                .findByStatusInAndPurchaseDateBetweenOrderByPurchaseDateAsc(
                        List.of(
                                PurchaseStatus.PARTIALLY_RECEIVED,
                                PurchaseStatus.RECEIVED
                        ),
                        getStartDate(startDate),
                        getEndDate(endDate)
                );
    }

    private BigDecimal zeroIfNull(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value;
    }

    // 1. SALES REPORT

    public Map<String, Object> getSalesReport(
            LocalDate startDate,
            LocalDate endDate) {

        List<Sales> sales = getCompletedSales(startDate, endDate);

        BigDecimal totalSales = BigDecimal.ZERO;

        for (Sales sale : sales) {
            totalSales = totalSales.add(
                    zeroIfNull(sale.getTotalAmount()));
        }

        Map<String, Object> response = new LinkedHashMap<>();

        response.put("reportType", "SALES_REPORT");
        response.put("startDate", startDate);
        response.put("endDate", endDate);
        response.put("totalTransactions", sales.size());
        response.put("totalSales", totalSales);
        response.put("sales", sales.stream().map(sale -> {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("salesId", sale.getId());
            item.put("salesNumber", sale.getSalesNumber());
            item.put("salesDate", sale.getSalesDate());
            item.put("totalAmount", sale.getTotalAmount());
            item.put("status", sale.getStatus());
            return item;
        }).toList());

        return response;
    }

    // 2. PURCHASE REPORT

    public Map<String, Object> getPurchaseReport(
            LocalDate startDate,
            LocalDate endDate) {

        List<Purchase> purchases =
                getValidPurchases(startDate, endDate);

        BigDecimal totalPurchases = BigDecimal.ZERO;

        for (Purchase purchase : purchases) {
            totalPurchases = totalPurchases.add(
                    zeroIfNull(purchase.getTotalAmount()));
        }

        Map<String, Object> response = new LinkedHashMap<>();

        response.put("reportType", "PURCHASE_REPORT");
        response.put("startDate", startDate);
        response.put("endDate", endDate);
        response.put("totalTransactions", purchases.size());
        response.put("totalPurchases", totalPurchases);
        response.put("purchases", purchases.stream().map(purchase -> {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("purchaseId", purchase.getId());
            item.put("purchaseNumber", purchase.getPurchaseNumber());
            item.put("purchaseDate", purchase.getPurchaseDate());
            item.put("totalAmount", purchase.getTotalAmount());
            item.put("status", purchase.getStatus());
            return item;
        }).toList());

        return response;
    }

    // 3. PROFIT REPORT

    public Map<String, Object> getProfitReport(
            LocalDate startDate,
            LocalDate endDate) {

        List<Sales> sales = getCompletedSales(startDate, endDate);

        BigDecimal totalRevenue = BigDecimal.ZERO;
        BigDecimal totalCost = BigDecimal.ZERO;

        for (Sales sale : sales) {

            for (SalesItem item : sale.getItems()) {

                BigDecimal sellingPrice =
                        zeroIfNull(item.getUnitPrice());

                BigDecimal costPrice = BigDecimal.ZERO;

                if (item.getProduct() != null) {
                    costPrice = zeroIfNull(
                            item.getProduct().getCostPrice());
                }

                int quantity = item.getQuantity() == null
                        ? 0 : item.getQuantity();

                totalRevenue = totalRevenue.add(
                        sellingPrice.multiply(
                                BigDecimal.valueOf(quantity)));

                totalCost = totalCost.add(
                        costPrice.multiply(
                                BigDecimal.valueOf(quantity)));
            }
        }

        BigDecimal grossProfit = totalRevenue.subtract(totalCost);

        Map<String, Object> response = new LinkedHashMap<>();

        response.put("reportType", "PROFIT_REPORT");
        response.put("startDate", startDate);
        response.put("endDate", endDate);
        response.put("totalRevenue", totalRevenue);
        response.put("totalCost", totalCost);
        response.put("grossProfit", grossProfit);

        return response;
    }

    // 4. INVENTORY REPORT

    public Map<String, Object> getInventoryReport() {

        List<Product> products = productRepository.findAll();

        long totalProducts = 0;
        long lowStockCount = 0;
        long outOfStockCount = 0;
        long totalQuantity = 0;

        BigDecimal totalInventoryValue = BigDecimal.ZERO;

        List<Map<String, Object>> productList = new ArrayList<>();

        for (Product product : products) {

            if (!Boolean.TRUE.equals(product.getActive())) {
                continue;
            }

            int quantity = product.getQuantity() == null
                    ? 0 : product.getQuantity();

            int minimumStock = product.getMinimumStock() == null
                    ? 0 : product.getMinimumStock();

            BigDecimal costPrice =
                    zeroIfNull(product.getCostPrice());

            BigDecimal stockValue = costPrice.multiply(
                    BigDecimal.valueOf(quantity));

            totalProducts++;
            totalQuantity += quantity;

            totalInventoryValue =
                    totalInventoryValue.add(stockValue);

            String stockStatus;

            if (quantity == 0) {
                stockStatus = "OUT_OF_STOCK";
                outOfStockCount++;

            } else if (quantity <= minimumStock) {
                stockStatus = "LOW_STOCK";
                lowStockCount++;

            } else {
                stockStatus = "NORMAL";
            }

            Map<String, Object> item = new LinkedHashMap<>();

            item.put("productId", product.getId());
            item.put("productCode", product.getProductCode());
            item.put("productName", product.getProductName());
            item.put("quantity", quantity);
            item.put("minimumStock", minimumStock);
            item.put("costPrice", costPrice);
            item.put("stockValue", stockValue);
            item.put("stockStatus", stockStatus);

            productList.add(item);
        }

        Map<String, Object> response = new LinkedHashMap<>();

        response.put("reportType", "INVENTORY_REPORT");
        response.put("totalProducts", totalProducts);
        response.put("totalQuantity", totalQuantity);
        response.put("totalInventoryValue", totalInventoryValue);
        response.put("lowStockCount", lowStockCount);
        response.put("outOfStockCount", outOfStockCount);
        response.put("products", productList);

        return response;
    }

    // 5. TOP SELLING PRODUCTS

    public Map<String, Object> getTopSellingProducts(
            LocalDate startDate,
            LocalDate endDate,
            int topN) {

        validateDates(startDate, endDate);

        if (topN <= 0) {
            throw new IllegalArgumentException(
                    "Top N must be greater than zero");
        }

        List<Sales> sales = getCompletedSales(startDate, endDate);

        Map<Long, Map<String, Object>> productMap =
                new HashMap<>();

        for (Sales sale : sales) {

            for (SalesItem item : sale.getItems()) {

                if (item.getProduct() == null) {
                    continue;
                }

                Long productId = item.getProduct().getId();

                Map<String, Object> data =
                        productMap.computeIfAbsent(productId, id -> {
                            Map<String, Object> newItem =
                                    new LinkedHashMap<>();

                            newItem.put("productId", id);
                            newItem.put("productName",
                                    item.getProductNameSnapshot() != null
                                            ? item.getProductNameSnapshot()
                                            : item.getProduct().getProductName());
                            newItem.put("totalQuantity", 0);
                            newItem.put("totalSales", BigDecimal.ZERO);

                            return newItem;
                        });

                int quantity = item.getQuantity() == null
                        ? 0 : item.getQuantity();

                int oldQuantity =
                        (int) data.get("totalQuantity");

                data.put("totalQuantity", oldQuantity + quantity);

                BigDecimal oldSales =
                        (BigDecimal) data.get("totalSales");

                data.put("totalSales",
                        oldSales.add(zeroIfNull(item.getSubtotal())));
            }
        }

        List<Map<String, Object>> topProducts =
                new ArrayList<>(productMap.values());

        topProducts.sort((a, b) ->
                Integer.compare(
                        (int) b.get("totalQuantity"),
                        (int) a.get("totalQuantity")
                ));

        if (topProducts.size() > topN) {
            topProducts = new ArrayList<>(
                    topProducts.subList(0, topN));
        }

        Map<String, Object> response = new LinkedHashMap<>();

        response.put("reportType", "TOP_SELLING_PRODUCTS");
        response.put("startDate", startDate);
        response.put("endDate", endDate);
        response.put("topN", topN);
        response.put("products", topProducts);

        return response;
    }

    // 6. MONTHLY SALES CHART

    public Map<String, Object> getMonthlySalesChart(
            LocalDate startDate,
            LocalDate endDate) {

        List<Sales> sales = getCompletedSales(startDate, endDate);

        Map<String, BigDecimal> monthlySales = new TreeMap<>();

        for (Sales sale : sales) {

            String month = YearMonth.from(
                    sale.getSalesDate()).toString();

            monthlySales.merge(
                    month,
                    zeroIfNull(sale.getTotalAmount()),
                    BigDecimal::add
            );
        }

        List<Map<String, Object>> chartData = new ArrayList<>();

        for (Map.Entry<String, BigDecimal> entry
                : monthlySales.entrySet()) {

            Map<String, Object> item = new LinkedHashMap<>();

            item.put("month", entry.getKey());
            item.put("totalSales", entry.getValue());

            chartData.add(item);
        }

        Map<String, Object> response = new LinkedHashMap<>();

        response.put("reportType", "MONTHLY_SALES_CHART");
        response.put("startDate", startDate);
        response.put("endDate", endDate);
        response.put("chartData", chartData);

        return response;
    }

    // 7. DASHBOARD STATISTICS

    public Map<String, Object> getDashboardStatistics(
            LocalDate startDate,
            LocalDate endDate) {

        List<Sales> sales = getCompletedSales(startDate, endDate);

        List<Purchase> purchases =
                getValidPurchases(startDate, endDate);

        List<Product> products = productRepository.findAll();

        BigDecimal totalSales = BigDecimal.ZERO;
        BigDecimal totalPurchases = BigDecimal.ZERO;

        for (Sales sale : sales) {
            totalSales = totalSales.add(
                    zeroIfNull(sale.getTotalAmount()));
        }

        for (Purchase purchase : purchases) {
            totalPurchases = totalPurchases.add(
                    zeroIfNull(purchase.getTotalAmount()));
        }

        long totalProducts = 0;
        long lowStockCount = 0;
        long outOfStockCount = 0;

        for (Product product : products) {

            if (!Boolean.TRUE.equals(product.getActive())) {
                continue;
            }

            totalProducts++;

            int quantity = product.getQuantity() == null
                    ? 0 : product.getQuantity();

            int minimumStock = product.getMinimumStock() == null
                    ? 0 : product.getMinimumStock();

            if (quantity == 0) {
                outOfStockCount++;

            } else if (quantity <= minimumStock) {
                lowStockCount++;
            }
        }

        Map<String, Object> response = new LinkedHashMap<>();

        response.put("reportType", "DASHBOARD_STATISTICS");
        response.put("startDate", startDate);
        response.put("endDate", endDate);
        response.put("totalSales", totalSales);
        response.put("totalSalesTransactions", sales.size());
        response.put("totalPurchases", totalPurchases);
        response.put("totalPurchaseTransactions", purchases.size());
        response.put("totalProducts", totalProducts);
        response.put("lowStockCount", lowStockCount);
        response.put("outOfStockCount", outOfStockCount);

        return response;
    }
}
