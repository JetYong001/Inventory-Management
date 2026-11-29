
package com.inventory.management.service;

import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;

import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Service
public class ReportPdfService {

    private static final float MARGIN = 50;
    private static final float FONT_SIZE = 10;
    private static final float LINE_HEIGHT = 15;

    public byte[] generatePdf(
            String reportTitle,
            Map<String, Object> reportData) {

        try (PDDocument document = new PDDocument();
             ByteArrayOutputStream outputStream =
                     new ByteArrayOutputStream()) {

            PDType1Font titleFont =
                    new PDType1Font(Standard14Fonts.FontName.HELVETICA_BOLD);

            PDType1Font bodyFont =
                    new PDType1Font(Standard14Fonts.FontName.HELVETICA);

            List<String> lines = new ArrayList<>();

            lines.add(reportTitle);
            lines.add("Generated At: " + LocalDateTime.now());
            lines.add("--------------------------------------------------");
            lines.add("");

            flattenMap(reportData, "", lines);

            PDPage page = new PDPage(PDRectangle.A4);
            document.addPage(page);

            PDPageContentStream contentStream =
                    new PDPageContentStream(document, page);

            float yPosition = page.getMediaBox().getHeight() - MARGIN;

            for (int i = 0; i < lines.size(); i++) {

                String line = lines.get(i);

                boolean isTitle = (i == 0);

                PDType1Font font = isTitle
                        ? titleFont
                        : bodyFont;

                float fontSize = isTitle ? 16 : FONT_SIZE;

                List<String> wrappedLines =
                        wrapText(line, 95);

                for (String wrappedLine : wrappedLines) {

                    if (yPosition < MARGIN) {

                        contentStream.close();

                        page = new PDPage(PDRectangle.A4);
                        document.addPage(page);

                        contentStream =
                                new PDPageContentStream(document, page);

                        yPosition =
                                page.getMediaBox().getHeight() - MARGIN;
                    }

                    contentStream.beginText();
                    contentStream.setFont(font, fontSize);
                    contentStream.newLineAtOffset(MARGIN, yPosition);
                    contentStream.showText(
                            sanitize(wrappedLine));
                    contentStream.endText();

                    yPosition -= LINE_HEIGHT;
                }

                if (isTitle) {
                    yPosition -= 10;
                }
            }

            contentStream.close();

            document.save(outputStream);

            return outputStream.toByteArray();

        } catch (IOException e) {

            throw new RuntimeException(
                    "Failed to generate PDF report", e);
        }
    }

    private void flattenMap(
            Map<String, Object> data,
            String prefix,
            List<String> lines) {

        for (Map.Entry<String, Object> entry
                : data.entrySet()) {

            String key = entry.getKey();
            Object value = entry.getValue();

            String label = prefix.isEmpty()
                    ? key
                    : prefix + " > " + key;

            if (value instanceof Map<?, ?> nestedMap) {

                lines.add(label + ":");

                Map<String, Object> convertedMap =
                        new java.util.LinkedHashMap<>();

                for (Map.Entry<?, ?> nestedEntry
                        : nestedMap.entrySet()) {

                    convertedMap.put(
                            String.valueOf(nestedEntry.getKey()),
                            nestedEntry.getValue());
                }

                flattenMap(convertedMap, label, lines);

            } else if (value instanceof Iterable<?> iterable) {

                lines.add(label + ":");

                int index = 1;

                for (Object item : iterable) {

                    if (item instanceof Map<?, ?> itemMap) {

                        lines.add("  Item " + index + ":");

                        Map<String, Object> convertedMap =
                                new java.util.LinkedHashMap<>();

                        for (Map.Entry<?, ?> itemEntry
                                : itemMap.entrySet()) {

                            convertedMap.put(
                                    String.valueOf(itemEntry.getKey()),
                                    itemEntry.getValue());
                        }

                        flattenMap(
                                convertedMap,
                                "    ",
                                lines);

                    } else {

                        lines.add("  " + index + ". " + item);
                    }

                    index++;
                }

            } else {

                lines.add(label + ": " + value);
            }
        }
    }

    private List<String> wrapText(
            String text,
            int maxLength) {

        List<String> result = new ArrayList<>();

        if (text == null || text.isEmpty()) {
            result.add("");
            return result;
        }

        String[] words = text.split("\\s+");

        StringBuilder currentLine = new StringBuilder();

        for (String word : words) {

            if (currentLine.length() + word.length() + 1
                    > maxLength) {

                if (!currentLine.isEmpty()) {
                    result.add(currentLine.toString());
                    currentLine.setLength(0);
                }
            }

            if (!currentLine.isEmpty()) {
                currentLine.append(" ");
            }

            currentLine.append(word);
        }

        if (!currentLine.isEmpty()) {
            result.add(currentLine.toString());
        }

        return result;
    }

    private String sanitize(String text) {

        if (text == null) {
            return "";
        }

        return text.replaceAll("[^\\x20-\\x7E]", "?");
    }
}
