import type { jsPDF } from "jspdf";
import { CUSTOMER_ACCEPTANCE_NOTICE, CUSTOMER_ACCEPTANCE_POINTS, CUSTOMER_ACKNOWLEDGEMENT, CUSTOMER_TERMS_SECTIONS } from "../../shared/customerTerms";

export function addCustomerTermsPage(pdf: jsPDF) {
  pdf.addPage();
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 34;
  const contentWidth = pageWidth - margin * 2;
  const columnGap = 18;
  const columnWidth = (contentWidth - columnGap) / 2;
  const columnStartY = 112;
  const footerY = pageHeight - margin;
  const sectionSplit = Math.ceil(CUSTOMER_TERMS_SECTIONS.length / 2);

  pdf.setTextColor(28, 51, 63);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(15);
  pdf.text("JIGUANG TOUR", margin, 42);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.text("4708 NWT Ltd. c/o JiGuang Tour", margin, 56);
  pdf.setDrawColor(36, 75, 96);
  pdf.setLineWidth(0.8);
  pdf.line(margin, 65, pageWidth - margin, 65);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(11);
  pdf.text("TERMS & CONDITIONS AND CUSTOMER ACKNOWLEDGEMENT", margin, 83);
  pdf.setFontSize(8);
  pdf.setTextColor(71, 94, 106);
  pdf.text("DIRECTLY OPERATED TOURS & ACTIVITIES", margin, 97);
  pdf.setTextColor(28, 51, 63);

  const renderSections = (sections: typeof CUSTOMER_TERMS_SECTIONS[number][], x: number) => {
    let y = columnStartY;
    for (const section of sections) {
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7.1);
      const headingLines = pdf.splitTextToSize(section.heading, columnWidth);
      pdf.text(headingLines, x, y);
      y += headingLines.length * 8.2 + 1;
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(6.45);
      for (const paragraph of section.paragraphs) {
        const lines = pdf.splitTextToSize(paragraph, columnWidth);
        pdf.text(lines, x, y);
        y += lines.length * 7.55 + 2;
      }
      for (const bullet of section.bullets || []) {
        const lines = pdf.splitTextToSize(`- ${bullet}`, columnWidth - 5);
        pdf.text(lines, x + 5, y);
        y += lines.length * 7.55 + 1;
      }
      for (const paragraph of section.closing || []) {
        const lines = pdf.splitTextToSize(paragraph, columnWidth);
        pdf.text(lines, x, y);
        y += lines.length * 7.55 + 2;
      }
      y += 3;
    }
    return y;
  };

  const leftEnd = renderSections(CUSTOMER_TERMS_SECTIONS.slice(0, sectionSplit), margin);
  const rightEnd = renderSections(CUSTOMER_TERMS_SECTIONS.slice(sectionSplit), margin + columnWidth + columnGap);
  let acknowledgementY = Math.max(leftEnd, rightEnd) + 4;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7.6);
  pdf.text(CUSTOMER_ACKNOWLEDGEMENT, margin, acknowledgementY);
  acknowledgementY += 10;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(6.4);
  const noticeLines = pdf.splitTextToSize(CUSTOMER_ACCEPTANCE_NOTICE, contentWidth);
  pdf.text(noticeLines, margin, acknowledgementY);
  acknowledgementY += noticeLines.length * 7.4 + 3;
  for (const point of CUSTOMER_ACCEPTANCE_POINTS) {
    const lines = pdf.splitTextToSize(`- ${point}`, contentWidth - 5);
    pdf.text(lines, margin + 5, acknowledgementY);
    acknowledgementY += lines.length * 7.4;
  }

  pdf.setDrawColor(206, 216, 221);
  pdf.setLineWidth(0.5);
  pdf.line(margin, footerY - 15, pageWidth - margin, footerY - 15);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7.3);
  pdf.text("JIGUANG TOUR", margin, footerY);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(6.8);
  pdf.text("159 Curry Drive, Yellowknife, NT, Canada X1A 0G4 · www.jiguang.ca", pageWidth - margin, footerY, { align: "right" });
}
