
package com.inventory.management.controller;

import com.inventory.management.service.ReportService;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.Map;

@RestController
@RequestMapping("/api/reports")
@CrossOrigin(origins = "*")
public class ReportController {

    private final ReportService reportService;

    public ReportController(ReportService reportService) {
        this.reportService = reportService;
    }

    // 1. SALES REPORT

    @GetMapping("/sales")
    public ResponseEntity<Map<String, Object>> getSalesReport(
            @RequestParam
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate startDate,

            @RequestParam
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate endDate) {

        return ResponseEntity.ok(
                reportService.getSalesReport(startDate, endDate));
    }

    // 2. PURCHASE REPORT

    @GetMapping("/purchases")
    public ResponseEntity<Map<String, Object>> getPurchaseReport(
            @RequestParam
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate startDate,

            @RequestParam
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate endDate) {

        return ResponseEntity.ok(
                reportService.getPurchaseReport(startDate, endDate));
    }

    // 3. PROFIT REPORT

    @GetMapping("/profit")
    public ResponseEntity<Map<String, Object>> getProfitReport(
            @RequestParam
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate startDate,

            @RequestParam
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate endDate) {

        return ResponseEntity.ok(
                reportService.getProfitReport(startDate, endDate));
    }

    // 4. INVENTORY REPORT

    @GetMapping("/inventory")
    public ResponseEntity<Map<String, Object>> getInventoryReport() {

        return ResponseEntity.ok(
                reportService.getInventoryReport());
    }

    // 5. TOP SELLING PRODUCTS

    @GetMapping("/top-selling-products")
    public ResponseEntity<Map<String, Object>> getTopSellingProducts(
            @RequestParam
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate startDate,

            @RequestParam
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate endDate,

            @RequestParam(defaultValue = "5")
            int topN) {

        return ResponseEntity.ok(
                reportService.getTopSellingProducts(
                        startDate, endDate, topN));
    }

    // 6. MONTHLY SALES CHART

    @GetMapping("/monthly-sales")
    public ResponseEntity<Map<String, Object>> getMonthlySalesChart(
            @RequestParam
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate startDate,

            @RequestParam
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate endDate) {

        return ResponseEntity.ok(
                reportService.getMonthlySalesChart(
                        startDate, endDate));
    }

    // 7. DASHBOARD STATISTICS

    @GetMapping("/dashboard")
    public ResponseEntity<Map<String, Object>> getDashboardStatistics(
            @RequestParam
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate startDate,

            @RequestParam
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate endDate) {

        return ResponseEntity.ok(
                reportService.getDashboardStatistics(
                        startDate, endDate));
    }
}
