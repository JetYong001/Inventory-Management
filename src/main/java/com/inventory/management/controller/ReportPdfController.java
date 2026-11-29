
package com.inventory.management.controller;

import com.inventory.management.service.ReportService;
import com.inventory.management.service.ReportPdfService;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.Locale;
import java.util.Map;

@RestController
@RequestMapping("/api/reports")
@CrossOrigin(origins = "*")
public class ReportPdfController {

    private final ReportService reportService;
    private final ReportPdfService reportPdfService;

    public ReportPdfController(
            ReportService reportService,
            ReportPdfService reportPdfService) {

        this.reportService = reportService;
        this.reportPdfService = reportPdfService;
    }

    @GetMapping("/{reportType}/pdf")
    public ResponseEntity<byte[]> downloadReportPdf(

            @PathVariable String reportType,

            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate startDate,

            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate endDate,

            @RequestParam(defaultValue = "5")
            int topN) {

        Map<String, Object> reportData;

        String normalizedType =
                reportType.toLowerCase(Locale.ROOT);

        switch (normalizedType) {

            case "sales":

                reportData = reportService.getSalesReport(
                        startDate, endDate);
                break;

            case "purchases":

                reportData = reportService.getPurchaseReport(
                        startDate, endDate);
                break;

            case "profit":

                reportData = reportService.getProfitReport(
                        startDate, endDate);
                break;

            case "inventory":

                reportData = reportService.getInventoryReport();
                break;

            case "top-selling-products":

                reportData =
                        reportService.getTopSellingProducts(
                                startDate,
                                endDate,
                                topN);
                break;

            case "monthly-sales":

                reportData =
                        reportService.getMonthlySalesChart(
                                startDate,
                                endDate);
                break;

            case "dashboard":

                reportData =
                        reportService.getDashboardStatistics(
                                startDate,
                                endDate);
                break;

            default:

                throw new IllegalArgumentException(
                        "Unsupported report type: " + reportType);
        }

        byte[] pdfBytes =
                reportPdfService.generatePdf(
                        normalizedType.toUpperCase(Locale.ROOT)
                                + " REPORT",
                        reportData);

        String fileName =
                normalizedType.replace("-", "_")
                        + "_report.pdf";

        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(
                        HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"" + fileName + "\"")
                .body(pdfBytes);
    }
}
