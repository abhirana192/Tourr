import type { jsPDF } from "jspdf";
import { CUSTOMER_ACCEPTANCE_NOTICE, CUSTOMER_ACCEPTANCE_POINTS, CUSTOMER_ACKNOWLEDGEMENT, CUSTOMER_TERMS_SECTIONS, THIRD_PARTY_TERMS_ACCEPTANCE, THIRD_PARTY_TERMS_SECTIONS, WINTER_GEAR_TERMS_SECTIONS } from "../../shared/customerTerms";

export function addCustomerTermsPage(pdf: jsPDF) {
  pdf.addPage();
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 30;
  const contentWidth = pageWidth - margin * 2;
  const columnGap = 20;
  const columnWidth = (contentWidth - columnGap) / 2;
  const columnStartY = 110;
  const footerY = pageHeight - 24;
  const sectionSplit = Math.ceil(CUSTOMER_TERMS_SECTIONS.length / 2);

  pdf.setTextColor(28, 51, 63);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(15);
  pdf.text("JIGUANG TOUR", margin, 42);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.text("4708 NWT Ltd. c/o JiGuang Tour", margin, 58);
  pdf.setDrawColor(36, 75, 96);
  pdf.setLineWidth(0.8);
  pdf.line(margin, 68, pageWidth - margin, 68);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(11);
  pdf.text("TERMS & CONDITIONS AND CUSTOMER ACKNOWLEDGEMENT", margin, 86);
  const renderSections = (sections: typeof CUSTOMER_TERMS_SECTIONS[number][], x: number) => {
    let y = columnStartY;
    for (const section of sections) {
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8.6);
      pdf.setTextColor(36, 75, 96);
      const headingLines = pdf.splitTextToSize(section.heading, columnWidth);
      pdf.text(headingLines, x, y);
      y += headingLines.length * 9.6 + 2;
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7.7);
      pdf.setTextColor(28, 51, 63);
      for (const paragraph of section.paragraphs) {
        const lines = pdf.splitTextToSize(paragraph, columnWidth);
        pdf.text(lines, x, y);
        y += lines.length * 8.6 + 2;
      }
      for (const bullet of section.bullets || []) {
        const lines = pdf.splitTextToSize(`- ${bullet}`, columnWidth - 7);
        pdf.text(lines, x + 7, y);
        y += lines.length * 8.6 + 2;
      }
      for (const paragraph of section.closing || []) {
        const lines = pdf.splitTextToSize(paragraph, columnWidth);
        pdf.text(lines, x, y);
        y += lines.length * 8.6 + 2;
      }
      y += 2.5;
    }
    return y;
  };

  const leftEnd = renderSections(CUSTOMER_TERMS_SECTIONS.slice(0, sectionSplit), margin);
  const rightEnd = renderSections(CUSTOMER_TERMS_SECTIONS.slice(sectionSplit), margin + columnWidth + columnGap);
  let acknowledgementY = Math.max(leftEnd, rightEnd) + 4;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.6);
  pdf.text(CUSTOMER_ACKNOWLEDGEMENT, margin, acknowledgementY);
  acknowledgementY += 9;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.7);
  const noticeLines = pdf.splitTextToSize(CUSTOMER_ACCEPTANCE_NOTICE, contentWidth);
  pdf.text(noticeLines, margin, acknowledgementY);
  acknowledgementY += noticeLines.length * 9 + 2;
  const acknowledgementColumnWidth = (contentWidth - 18) / 2;
  const acknowledgementColumnEnds = [acknowledgementY, acknowledgementY];
  CUSTOMER_ACCEPTANCE_POINTS.forEach((point, index) => {
    const column = index < 4 ? 0 : 1;
    const x = margin + column * (acknowledgementColumnWidth + 18);
    const lines = pdf.splitTextToSize(`- ${point}`, acknowledgementColumnWidth - 6);
    pdf.text(lines, x, acknowledgementColumnEnds[column]);
    acknowledgementColumnEnds[column] += lines.length * 9 + 2;
  });

  pdf.setDrawColor(206, 216, 221);
  pdf.setLineWidth(0.5);
  pdf.line(margin, footerY - 15, pageWidth - margin, footerY - 15);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.2);
  pdf.text("JIGUANG TOUR", margin, footerY);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.6);
  pdf.text("159 Curry Drive, Yellowknife, NT, Canada X1A 0G4 · www.jiguang.ca", pageWidth - margin, footerY, { align: "right" });
}

export function addThirdPartyTermsPage(pdf: jsPDF) {
  pdf.addPage();
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 30;
  const contentWidth = pageWidth - margin * 2;
  const columnGap = 20;
  const columnWidth = (contentWidth - columnGap) / 2;
  const columnStartY = 119;
  const footerY = pageHeight - 24;
  const sectionSplit = Math.floor(THIRD_PARTY_TERMS_SECTIONS.length / 2);

  pdf.setTextColor(28, 51, 63);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(15);
  pdf.text("JIGUANG TOUR", margin, 42);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.text("4708 NWT Ltd. c/o JiGuang Tour", margin, 58);
  pdf.setDrawColor(36, 75, 96);
  pdf.setLineWidth(0.8);
  pdf.line(margin, 68, pageWidth - margin, 68);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(11);
  pdf.text("THIRD-PARTY TOUR & ACTIVITIES", margin, 86);
  pdf.setFontSize(9);
  pdf.text("TERMS & CONDITIONS AND CUSTOMER ACKNOWLEDGEMENT", margin, 101);

  const renderSections = (sections: typeof THIRD_PARTY_TERMS_SECTIONS[number][], x: number) => {
    let y = columnStartY;
    for (const section of sections) {
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(11.3);
      pdf.setTextColor(36, 75, 96);
      const headingLines = pdf.splitTextToSize(section.heading, columnWidth);
      pdf.text(headingLines, x, y);
      y += headingLines.length * 12.3 + 2;
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(10.3);
      pdf.setTextColor(28, 51, 63);
      for (const paragraph of section.paragraphs) {
        const lines = pdf.splitTextToSize(paragraph, columnWidth);
        pdf.text(lines, x, y);
        y += lines.length * 12.4 + 8.5;
      }
      y += 10;
    }
    return y;
  };

  const leftEnd = renderSections(THIRD_PARTY_TERMS_SECTIONS.slice(0, sectionSplit), margin);
  const rightEnd = renderSections(THIRD_PARTY_TERMS_SECTIONS.slice(sectionSplit), margin + columnWidth + columnGap);
  const acknowledgementY = Math.max(leftEnd, rightEnd) + 8;
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10.3);
  pdf.setTextColor(36, 75, 96);
  pdf.text("CUSTOMER ACKNOWLEDGEMENT & ACCEPTANCE", margin, acknowledgementY);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(10.3);
  pdf.setTextColor(28, 51, 63);
  const acceptanceLines = pdf.splitTextToSize(THIRD_PARTY_TERMS_ACCEPTANCE, contentWidth);
  pdf.text(acceptanceLines, margin, acknowledgementY + 15);

  pdf.setDrawColor(206, 216, 221);
  pdf.setLineWidth(0.5);
  pdf.line(margin, footerY - 15, pageWidth - margin, footerY - 15);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.2);
  pdf.text("JIGUANG TOUR", margin, footerY);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.6);
  pdf.text("159 Curry Drive, Yellowknife, NT, Canada X1A 0G4 · www.jiguang.ca", pageWidth - margin, footerY, { align: "right" });
}

export function addWinterGearTermsPage(pdf: jsPDF) {
  pdf.addPage();
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 30;
  const contentWidth = pageWidth - margin * 2;
  const columnGap = 24;
  const columnWidth = (contentWidth - columnGap) / 2;
  const columnStartY = 122;
  const footerY = pageHeight - 24;
  const sectionSplit = 3;

  pdf.setTextColor(28, 51, 63);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(15);
  pdf.text("JIGUANG TOUR", margin, 42);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.text("4708 NWT Ltd. c/o JiGuang Tour", margin, 58);
  pdf.setDrawColor(36, 75, 96);
  pdf.setLineWidth(0.8);
  pdf.line(margin, 68, pageWidth - margin, 68);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(12);
  pdf.text("WINTER GEAR RENTAL", margin, 88);
  pdf.setFontSize(9.5);
  pdf.text("TERMS & CONDITIONS AND CUSTOMER ACKNOWLEDGEMENT", margin, 104);

  const renderSections = (sections: typeof WINTER_GEAR_TERMS_SECTIONS[number][], x: number) => {
    let y = columnStartY;
    for (const section of sections) {
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(11);
      pdf.setTextColor(36, 75, 96);
      const headingLines = pdf.splitTextToSize(section.heading, columnWidth);
      pdf.text(headingLines, x, y);
      y += headingLines.length * 13 + 3;
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(10.2);
      pdf.setTextColor(28, 51, 63);
      for (const paragraph of section.paragraphs) {
        const lines = pdf.splitTextToSize(paragraph, columnWidth);
        pdf.text(lines, x, y);
        y += lines.length * 12.2 + 6;
      }
      y += 12;
    }
    return y;
  };

  renderSections(WINTER_GEAR_TERMS_SECTIONS.slice(0, sectionSplit), margin);
  renderSections(WINTER_GEAR_TERMS_SECTIONS.slice(sectionSplit), margin + columnWidth + columnGap);

  pdf.setDrawColor(206, 216, 221);
  pdf.setLineWidth(0.5);
  pdf.line(margin, footerY - 15, pageWidth - margin, footerY - 15);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8.2);
  pdf.text("JIGUANG TOUR", margin, footerY);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.6);
  pdf.text("159 Curry Drive, Yellowknife, NT, Canada X1A 0G4 · www.jiguang.ca", pageWidth - margin, footerY, { align: "right" });
}
