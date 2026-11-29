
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

    @PostMapping
    public ResponseEntity<GeneratedReport> saveReport(
            @RequestBody Map<String, Object> request) {

        String reportName = String.valueOf(
                request.get("reportName"));

        String reportType = String.valueOf(
                request.get("reportType"));

        String reportData = String.valueOf(
                request.get("reportData"));

        if (reportName.isBlank()
                || reportType.isBlank()
                || reportData.isBlank()
                || "null".equals(reportData)) {

            throw new IllegalArgumentException(
                    "Report information is required.");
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

    @GetMapping
    public ResponseEntity<List<GeneratedReport>> getAllReports() {

        return ResponseEntity.ok(
                repository.findAllByOrderByGeneratedAtDesc());
    }

    @GetMapping("/{id}")
    public ResponseEntity<GeneratedReport> getReport(
            @PathVariable Long id) {

        return ResponseEntity.ok(
                repository.findById(id)
                        .orElseThrow(() ->
                                new IllegalArgumentException(
                                        "Generated report not found.")));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteReport(
            @PathVariable Long id) {

        GeneratedReport report = repository.findById(id)
                .orElseThrow(() ->
                        new IllegalArgumentException(
                                "Generated report not found."));

        repository.delete(report);

        return ResponseEntity.noContent().build();
    }
}
