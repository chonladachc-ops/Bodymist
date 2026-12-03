/* ==========================================================
   Body Scent — shared script (product.html, order.html, admin.html)
   Each section runs only if its page elements exist.
   ========================================================== */

(function () {
  "use strict";

  /* ---------- Config ---------- */
  var APPS_SCRIPT_URL =
    "https://script.google.com/macros/s/AKfycbzb4A9DiIMTQFxFSj1OpHBpt0INze1XXNXVhPwFewlfRMvIyD0dZt9mjys-NDwGZBYMkA/exec";

  var SHEET_CSV_URL =
    "https://docs.google.com/spreadsheets/d/e/2PACX-1vTm62Ix9rLN3_bmwDdUg0xNdRh0mDB7mKGXprmD534Dfohs839bJpiXohLQgyGMpqisqa01lxyl-VM8/pub?gid=0&single=true&output=csv";

  var MOODS = [
    { key: "all", label: "ทั้งหมด" },
    { key: "fresh", label: "Fresh" },
    { key: "sweet", label: "Sweet" },
    { key: "confident", label: "Confident" },
    { key: "romance", label: "Romance" }
  ];

  var TYPE_LABELS = { spray: "สเปรย์", rollon: "โรลออน" };

  /* ---------- Helpers ---------- */
  function $(selector, root) {
    return (root || document).querySelector(selector);
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        var value = attrs[key];
        if (value === null || value === undefined || value === false) return;
        if (key === "className") node.className = value;
        else if (key === "text") node.textContent = value;
        else node.setAttribute(key, value);
      });
    }
    (children || []).forEach(function (child) {
      if (child) node.appendChild(child);
    });
    return node;
  }

  function formatPrice(value) {
    var n = Number(value);
    return isNaN(n) ? String(value) : n.toLocaleString("th-TH");
  }

  function getParam(name) {
    return new URLSearchParams(window.location.search).get(name);
  }

  /* ==========================================================
     1) product.html — product cards + mood filter
     ========================================================== */
  function initProductPage() {
    var filterBar = $("#filter-bar");
    var list = $("#product-list");
    if (!filterBar || !list) return;

    var products = [];
    var currentMood = "all";

    var requested = (getParam("mood") || "").toLowerCase();
    if (
      MOODS.some(function (m) {
        return m.key === requested;
      })
    ) {
      currentMood = requested;
    }

    function buildFilterBar() {
      filterBar.innerHTML = "";
      filterBar.classList.add("filter");

      MOODS.forEach(function (mood) {
        var btn = el("button", {
          type: "button",
          className: "filter__btn",
          "data-mood": mood.key === "all" ? null : mood.key,
          "data-filter": mood.key,
          "aria-pressed": mood.key === currentMood ? "true" : "false"
        });
        if (mood.key !== "all") {
          btn.appendChild(el("span", { className: "mood-dot", "aria-hidden": "true" }));
        }
        btn.appendChild(document.createTextNode(mood.label));
        btn.addEventListener("click", function () {
          setMood(mood.key);
        });
        filterBar.appendChild(btn);
      });
    }

    function setMood(key) {
      currentMood = key;
      Array.prototype.forEach.call(filterBar.querySelectorAll(".filter__btn"), function (btn) {
        btn.setAttribute(
          "aria-pressed",
          btn.getAttribute("data-filter") === key ? "true" : "false"
        );
      });
      renderProducts();
    }

    function orderUrl(product) {
      var itemName = product.name + (product.size ? " " + product.size : "");
      return (
        "order.html?item=" +
        encodeURIComponent(itemName) +
        "&price=" +
        encodeURIComponent(product.price)
      );
    }

    function buildCard(product) {
      var sizeText = product.size || TYPE_LABELS[product.type] || "";

      var media = el("div", { className: "product-card__media" }, [
        el("img", {
          src: product.image,
          alt: product.name,
          loading: "lazy"
        })
      ]);

      var meta = el("div", { className: "product-card__meta" }, [
        el("span", { className: "mood-dot", "aria-hidden": "true" }),
        el("span", { text: sizeText })
      ]);

      var name = el("h3", { className: "product-card__name", text: product.name });
      var line = el("span", { className: "mood-line", "aria-hidden": "true" });

      var footer = el("div", { className: "product-card__footer" }, [
        el("span", { className: "price", text: formatPrice(product.price) + " บาท" }),
        el("a", {
          className: "btn",
          href: orderUrl(product),
          text: "สั่งซื้อ"
        })
      ]);

      return el(
        "article",
        { className: "product-card", "data-mood": product.mood },
        [media, meta, name, line, footer]
      );
    }

    function renderProducts() {
      list.innerHTML = "";
      list.classList.add("product-grid");

      var visible = products.filter(function (p) {
        return currentMood === "all" || p.mood === currentMood;
      });

      if (!visible.length) {
        list.appendChild(el("p", { text: "ไม่พบสินค้าในหมวดนี้" }));
        return;
      }

      visible.forEach(function (product) {
        list.appendChild(buildCard(product));
      });
    }

    buildFilterBar();

    fetch("products.json")
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then(function (data) {
        products = Array.isArray(data) ? data : [];
        renderProducts();
      })
      .catch(function (error) {
        console.error(error);
        list.innerHTML = "";
        list.appendChild(el("p", { text: "ไม่สามารถโหลดข้อมูลสินค้าได้ กรุณาลองใหม่อีกครั้ง" }));
      });
  }

  /* ==========================================================
     2) order.html — prefill from URL, submit to Apps Script
     ========================================================== */
  function initOrderPage() {
    var form = $("#orderForm");
    if (!form) return;

    var itemsField = $("#items");
    var totalField = $("#total");

    // Fill both fields from URL parameters as soon as the page loads
    var item = getParam("item");
    var price = getParam("price");
    if (itemsField && item !== null) itemsField.value = item;
    if (totalField && price !== null) totalField.value = price;

    form.addEventListener("submit", function (event) {
      event.preventDefault();

      var payload = {
        customerName: $("#customerName").value.trim(),
        contact: $("#contact").value.trim(),
        items: $("#items").value.trim(),
        total: $("#total").value.trim(),
        note: $("#note") ? $("#note").value.trim() : ""
      };

      var submitBtn = form.querySelector('[type="submit"]');
      if (submitBtn) submitBtn.disabled = true;

      fetch(APPS_SCRIPT_URL, {
        method: "POST",
        body: JSON.stringify(payload)
      })
        .then(function () {
          window.location.href = "thankyou.html";
        })
        .catch(function (error) {
          console.error(error);
          if (submitBtn) submitBtn.disabled = false;
          alert("เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง");
        });
    });
  }

  /* ==========================================================
     3) admin.html — load orders from published sheet (CSV)
     ========================================================== */

  // Minimal CSV parser: handles quoted fields, escaped quotes ("")
  // and line breaks inside quotes.
  function parseCSV(text) {
    var rows = [];
    var row = [];
    var field = "";
    var inQuotes = false;
    var i = 0;

    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1); // strip BOM

    while (i < text.length) {
      var ch = text[i];

      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i += 2;
            continue;
          }
          inQuotes = false;
          i++;
          continue;
        }
        field += ch;
        i++;
        continue;
      }

      if (ch === '"') {
        inQuotes = true;
        i++;
      } else if (ch === ",") {
        row.push(field);
        field = "";
        i++;
      } else if (ch === "\r" || ch === "\n") {
        if (ch === "\r" && text[i + 1] === "\n") i++;
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
        i++;
      } else {
        field += ch;
        i++;
      }
    }

    // last field / row
    if (field !== "" || row.length) {
      row.push(field);
      rows.push(row);
    }

    // drop completely empty rows
    return rows.filter(function (r) {
      return r.some(function (cell) {
        return cell.trim() !== "";
      });
    });
  }

  function initAdminPage() {
    var tbody = $("#ordersTable tbody");
    if (!tbody) return;

    var COLUMNS = 6; // วันเวลา, ชื่อลูกค้า, เบอร์โทร/Line, รายการสินค้า, จำนวนเงินรวม, หมายเหตุ

    function showMessage(message) {
      tbody.innerHTML = "";
      var td = el("td", { colspan: String(COLUMNS), text: message });
      td.style.textAlign = "center";
      tbody.appendChild(el("tr", null, [td]));
    }

    showMessage("กำลังโหลดข้อมูล...");

    // cache-busting param so new orders show up right away
    var url = SHEET_CSV_URL + "&_=" + Date.now();

    fetch(url)
      .then(function (res) {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.text();
      })
      .then(function (text) {
        var rows = parseCSV(text);

        // first row is the sheet header
        var dataRows = rows.slice(1);

        if (!dataRows.length) {
          showMessage("ยังไม่มีรายการสั่งซื้อ");
          return;
        }

        // newest first (new orders are appended to the bottom of the sheet)
        dataRows.reverse();

        tbody.innerHTML = "";
        dataRows.forEach(function (r) {
          var tr = document.createElement("tr");
          for (var c = 0; c < COLUMNS; c++) {
            var value = r[c] !== undefined ? r[c] : "";
            tr.appendChild(el("td", { text: value }));
          }
          tbody.appendChild(tr);
        });
      })
      .catch(function (error) {
        console.error(error);
        showMessage("ไม่สามารถโหลดข้อมูลได้ กรุณาลองใหม่อีกครั้ง");
      });
  }

  /* ---------- Init ---------- */
  document.addEventListener("DOMContentLoaded", function () {
    initProductPage();
    initOrderPage();
    initAdminPage();
  });
})();
