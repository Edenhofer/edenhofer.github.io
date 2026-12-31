import "/vendor/jspdf-4.2.1/dist/jspdf.umd.min.js";

const blue = "#076abb";
const ink = "#20252b";
const margin = 42;

// PDF Helvetica lacks some letters, such as the Czech caron in Vánočka.
function drawTitle(pdf, title, width, baseline) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width * 4);
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.font = "bold 96px sans-serif";
  ctx.fillStyle = ink;
  ctx.fillText(title, 0, 96, canvas.width);
  pdf.addImage(canvas, "PNG", margin, baseline - 24, width, 32);
}

// Reuse the index illustrations, including the inline mushroom SVG.
async function illustration(link) {
  let image = link.querySelector(".drawing");
  if (image instanceof SVGElement) {
    const svg = image.cloneNode(true);
    svg.setAttribute("width", "360");
    svg.setAttribute("height", "260");
    svg.style.cssText = "color:#9a5033;--paper:white";
    image = new Image();
    image.src = "data:image/svg+xml," + encodeURIComponent(new XMLSerializer().serializeToString(svg));
  }
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 360;
  canvas.height = 264;
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

// Measure and draw from the same line breaks. Keep the footer clear on long recipes.
function layout(pdf, link, size) {
  const template = link.querySelector("template");
  const width = pdf.internal.pageSize.getWidth() - 2 * margin;
  const lines = [];
  let x = margin, y = 48, available = width;
  function paragraph(text, fontSize = size, bold = false, color = ink, indent = 0, url) {
    pdf.setFont("helvetica", bold ? "bold" : "normal").setFontSize(fontSize);
    for (const line of pdf.splitTextToSize(text.trim(), available - indent)) {
      lines.push({ line, x: x + indent, y, fontSize, bold, color, url });
      y += fontSize * 1.3;
    }
    y += size * .42;
  }

  paragraph(link.closest(".group").dataset.course.toUpperCase(), 10, true, blue);
  y += 12;
  available -= 95;
  if (/[^\x00-\xff’–—]/u.test(template.dataset.title)) {
    lines.push({ title: template.dataset.title, width: available, y });
  } else {
    paragraph(template.dataset.title, 24, true);
  }
  y = Math.max(119, y);
  available = width;
  const vera = template.content.querySelector(".vera");
  if (vera) paragraph(vera.textContent, 10, true, "#954708");
  const summary = [...template.content.children].filter(el => el.matches("span"));
  if (summary.length) paragraph(summary.map(el => el.textContent).join("    /    "), 10, true, blue);

  let columnTop, ingredientsEnd;
  for (const el of template.content.children) {
    if (el.matches("span, hr, .vera")) continue;
    if (el.matches("h2") && el.textContent === "Ingredients") {
      columnTop = y + 13;
      y = columnTop;
      available = width * .34;
    } else if (el.matches("h2") && el.textContent === "Instructions") {
      ingredientsEnd = y;
      y = columnTop;
      x = margin + width * .39;
      available = width * .61;
    }
    if (el.matches("h2,h3")) {
      y += 6;
      paragraph(el.textContent, el.matches("h2") ? size * 1.22 : size, true, el.matches("h3") ? blue : ink);
    } else if (el.matches("ul,ol")) {
      [...el.children].forEach((item, i) => {
        lines.push({ line: el.matches("ol") ? (i + 1) + "." : "•", x, y, fontSize: size, bold: true, color: blue });
        paragraph(item.textContent, size, false, ink, 18);
      });
    } else {
      const url = el.querySelector("a")?.getAttribute("href");
      paragraph(el.textContent, size, false, url ? blue : ink, 0, url && new URL(url, location.href).href);
    }
  }
  if (Math.max(y, ingredientsEnd || 0) > pdf.internal.pageSize.getHeight() - 48) return null;
  return lines;
}

export async function saveCookbook() {
  const pdf = new window.jspdf.jsPDF({ unit: "pt", format: "a4", compress: true });
  pdf.setProperties({ title: "Our cookbook", author: "Vera & Gordian" });
  const right = pdf.internal.pageSize.getWidth() - margin;
  const bottom = pdf.internal.pageSize.getHeight() - 30;
  const recipes = document.querySelectorAll(".group a[data-tags]");
  for (const [index, link] of recipes.entries()) {
    if (index) pdf.addPage();
    let lines;
    for (let size = 12; size >= 9 && !lines; size -= .25) lines = layout(pdf, link, size);
    if (!lines) throw new Error("Recipe exceeds one page: " + link.href);
    for (const { line, x, y, fontSize, bold, color, url, title, width } of lines) {
      if (title) {
        drawTitle(pdf, title, width, y);
        continue;
      }
      pdf.setFont("helvetica", bold ? "bold" : "normal").setFontSize(fontSize).setTextColor(color);
      if (url) pdf.textWithLink(line, x, y, { url });
      else pdf.text(line, x, y);
    }
    pdf.addImage(await illustration(link), "PNG", right - 90, 31, 90, 66);
    pdf.setDrawColor("#c6ced5").line(margin, bottom - 14, right, bottom - 14);
    pdf.setFont("helvetica", "normal").setFontSize(9).setTextColor(blue);
    pdf.textWithLink("Vera & Gordian  /  Our cookbook", margin, bottom, { url: link.href });
    pdf.text((index + 1) + " / " + recipes.length, right, bottom, { align: "right" });
  }
  pdf.save("cookbook.pdf");
}
