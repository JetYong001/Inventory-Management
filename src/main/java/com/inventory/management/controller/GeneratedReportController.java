
package com.inventory.management.controller;

import com.inventory.management.entity.GeneratedReport;
import com.inventory.management.repository.GeneratedReportRepository;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/generated-reports")
@CrossOrigin(origins = "*")
public class GeneratedReportController {

    private final GeneratedReportRepository repository;

    public GeneratedReportController(
            GeneratedReportRepository repository) {
        this.repository = repository;
    }

    // =====================================================
    // CREATE GENERATED REPORT
    // =====================================================

    @PostMapping
    public ResponseEntity<GeneratedReport> saveReport(
            @RequestBody Map<String, Object> request) {

        String reportName = request.get("reportName") instanceof String
                ? ((String) request.get("reportName")).trim()
                : "";

        String reportType = request.get("reportType") instanceof String
                ? ((String) request.get("reportType")).trim()
                : "";

        String reportData = request.get("reportData") instanceof String
                ? (String) request.get("reportData")
                : "";

        if (reportName.isBlank()
                || reportType.isBlank()
                || reportData.isBlank()) {

            throw new IllegalArgumentException(
                    "Report information is required.");
        }

        if (reportName.length() > 150) {
            throw new IllegalArgumentException(
                    "Report name must not exceed 150 characters.");
        }

        GeneratedReport report = new GeneratedReport();

        report.setReportName(reportName);
        report.setReportType(reportType);
        report.setReportData(reportData);

        Object startDate = request.get("startDate");
        Object endDate = request.get("endDate");

        if (startDate != null && !startDate.toString().isBlank()) {
            report.setStartDate(
                    LocalDate.parse(startDate.toString()));
        }

        if (endDate != null && !endDate.toString().isBlank()) {
            report.setEndDate(
                    LocalDate.parse(endDate.toString()));
        }

        return ResponseEntity.status(HttpStatus.CREATED)
                .body(repository.save(report));
    }

    // =====================================================
    // GET ALL GENERATED REPORTS
    // =====================================================

    @GetMapping
    public ResponseEntity<List<GeneratedReport>> getAllReports() {

        return ResponseEntity.ok(
                repository.findAllByOrderByGeneratedAtDesc());
    }

    // =====================================================
    // GET GENERATED REPORT BY ID
    // =====================================================

    @GetMapping("/{id}")
    public ResponseEntity<GeneratedReport> getReport(
            @PathVariable Long id) {

        return ResponseEntity.ok(
                findReport(id));
    }

    // =====================================================
    // EDIT GENERATED REPORT NAME
    // =====================================================

    @PutMapping("/{id}/name")
    public ResponseEntity<GeneratedReport> updateReportName(
            @PathVariable Long id,
            @RequestBody Map<String, Object> request) {

        Object requestedName = request.get("reportName");

        String reportName = requestedName instanceof String
                ? ((String) requestedName).trim()
                : "";

        // Validate name
        if (reportName.isBlank()) {
            throw new IllegalArgumentException(
                    "Report name is required.");
        }

        if (reportName.length() > 150) {
            throw new IllegalArgumentException(
                    "Report name must not exceed 150 characters.");
        }

        // Find existing report
        GeneratedReport report = findReport(id);

        // Update only report name
        report.setReportName(reportName);

        // Save changes
        GeneratedReport updatedReport = repository.save(report);

        return ResponseEntity.ok(updatedReport);
    }

    // =====================================================
    // DELETE GENERATED REPORT
    // =====================================================

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteReport(
            @PathVariable Long id) {

        GeneratedReport report = findReport(id);

        repository.delete(report);

        return ResponseEntity.noContent().build();
    }

    // =====================================================
    // COMMON FIND METHOD
    // =====================================================

    private GeneratedReport findReport(Long id) {

        return repository.findById(id)
                .orElseThrow(() ->
                        new IllegalArgumentException(
                                "Generated report not found."));
    }
}
