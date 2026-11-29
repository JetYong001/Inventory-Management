package com.inventory.management.dto.response;

import com.inventory.management.enums.ChartType;
import com.inventory.management.enums.DateRangeType;
import com.inventory.management.enums.ReportType;
import com.inventory.management.enums.SortDirection;

import java.time.LocalDate;
import java.time.LocalDateTime;

public class ReportConfigurationResponse {

    private String configurationId;
    private String reportName;
    private ReportType reportType;
    private DateRangeType dateRangeType;
    private LocalDate startDate;
    private LocalDate endDate;
    private String filterOptions;
    private String groupBy;
    private String sortBy;
    private SortDirection sortDirection;
    private ChartType chartType;
    private Integer topN;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    public ReportConfigurationResponse(
            String configurationId,
            String reportName,
            ReportType reportType,
            DateRangeType dateRangeType,
            LocalDate startDate,
            LocalDate endDate,
            String filterOptions,
            String groupBy,
            String sortBy,
            SortDirection sortDirection,
            ChartType chartType,
            Integer topN,
            LocalDateTime createdAt,
            LocalDateTime updatedAt) {

        this.configurationId = configurationId;
        this.reportName = reportName;
        this.reportType = reportType;
        this.dateRangeType = dateRangeType;
        this.startDate = startDate;
        this.endDate = endDate;
        this.filterOptions = filterOptions;
        this.groupBy = groupBy;
        this.sortBy = sortBy;
        this.sortDirection = sortDirection;
        this.chartType = chartType;
        this.topN = topN;
        this.createdAt = createdAt;
        this.updatedAt = updatedAt;
    }

    public String getConfigurationId() {
        return configurationId;
    }

    public String getReportName() {
        return reportName;
    }

    public ReportType getReportType() {
        return reportType;
    }

    public DateRangeType getDateRangeType() {
        return dateRangeType;
    }

    public LocalDate getStartDate() {
        return startDate;
    }

    public LocalDate getEndDate() {
        return endDate;
    }

    public String getFilterOptions() {
        return filterOptions;
    }

    public String getGroupBy() {
        return groupBy;
    }

    public String getSortBy() {
        return sortBy;
    }

    public SortDirection getSortDirection() {
        return sortDirection;
    }

    public ChartType getChartType() {
        return chartType;
    }

    public Integer getTopN() {
        return topN;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }
}