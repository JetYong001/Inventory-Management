package com.inventory.management.service;

import com.inventory.management.dto.response.DashboardSummaryResponse;
import com.inventory.management.dto.response.DashboardSummaryResponse.TrendPoint;
import com.inventory.management.repository.DashboardDataRowProjection;
import com.inventory.management.repository.ProductRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

@Service
public class DashboardService {

    private final ProductRepository productRepository;

    public DashboardService(ProductRepository productRepository) {
        this.productRepository = productRepository;
    }

    @Transactional(readOnly = true)
    public DashboardSummaryResponse getSummary(
            int months,
            LocalDateTime startDate,
            LocalDateTime endDate
    ) {
        validateRequest(months, startDate, endDate);

        List<DashboardDataRowProjection> rows =
                productRepository.getDashboardData(startDate, endDate);

        DashboardSummaryResponse response =
                new DashboardSummaryResponse();

        List<TrendPoint> salesTrend = new ArrayList<>();
        List<TrendPoint> purchaseTrend = new ArrayList<>();

        for (DashboardDataRowProjection row : rows) {
            if (row.getRowType() == null) {
                continue;
            }

            switch (row.getRowType().toUpperCase()) {
                case "INVENTORY" -> {
                    response.setTotalStockQuantity(
                            safeLong(row.getTotalStockQuantity())
                    );
                    response.setTotalInventoryValue(
                            safeMoney(row.getTotalInventoryValue())
                    );
                    response.setTotalProducts(
                            safeLong(row.getTotalProducts())
                    );
                    response.setInStockCount(
                            safeLong(row.getInStockCount())
                    );
                    response.setLowStockCount(
                            safeLong(row.getLowStockCount())
                    );
                    response.setOutOfStockCount(
                            safeLong(row.getOutOfStockCount())
                    );
                }
                case "SALES" -> salesTrend.add(
                        new TrendPoint(
                                row.getPeriod(),
                                safeMoney(row.getAmount())
                        )
                );
                case "PURCHASES" -> purchaseTrend.add(
                        new TrendPoint(
                                row.getPeriod(),
                                safeMoney(row.getAmount())
                        )
                );
                default -> {
                    // Ignore any unexpected row type.
                }
            }
        }

        salesTrend.sort(Comparator.comparing(TrendPoint::getPeriod));
        purchaseTrend.sort(Comparator.comparing(TrendPoint::getPeriod));

        response.setSalesTrend(salesTrend);
        response.setPurchaseTrend(purchaseTrend);
        response.setSalesTotal(sum(salesTrend));
        response.setPurchaseTotal(sum(purchaseTrend));

        return response;
    }

    private void validateRequest(
            int months,
            LocalDateTime startDate,
            LocalDateTime endDate
    ) {
        if (months != 1 && months != 3 && months != 6 && months != 12) {
            throw new IllegalArgumentException(
                    "Months must be 1, 3, 6 or 12"
            );
        }

        if (startDate == null || endDate == null) {
            throw new IllegalArgumentException(
                    "Start date and end date are required"
            );
        }

        if (startDate.isAfter(endDate)) {
            throw new IllegalArgumentException(
                    "Start date cannot be after end date"
            );
        }

        long days = ChronoUnit.DAYS.between(startDate, endDate);
        if (days > 370) {
            throw new IllegalArgumentException(
                    "Dashboard date range cannot exceed 370 days"
            );
        }
    }

    private BigDecimal sum(List<TrendPoint> points) {
        return points.stream()
                .map(point -> safeMoney(point.getTotal()))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    private Long safeLong(Long value) {
        return value == null ? 0L : value;
    }

    private BigDecimal safeMoney(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value;
    }
}
