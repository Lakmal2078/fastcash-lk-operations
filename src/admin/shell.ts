import { escapeHtml } from "./components";

export interface AdminNavItem {
  id: string;
  label: string;
  href: string;
}

/**
 * Only links to sections that exist on the rendered admin dashboard.
 * Future module routes (Transactions, Users, Reports, etc.) will be added
 * when those sections ship so there are no broken navigation links.
 */
export const ADMIN_NAV_ITEMS: readonly AdminNavItem[] = Object.freeze([
  { id: "overview", label: "Overview", href: "#admin-header" },
  { id: "trends", label: "Trends & Summary", href: "#section-trends" },
  { id: "r2", label: "Storage (R2)", href: "#section-r2-analytics" },
  { id: "funnel", label: "Attribution Funnel", href: "#section-attribution-funnel" },
  { id: "channel", label: "Channel Growth", href: "#section-channel-growth" },
  { id: "odds-budget", label: "Odds Budget", href: "#section-odds-budget" },
  { id: "tips-perf", label: "Tips Performance", href: "#section-tips-performance" },
  { id: "bot-kit", label: "Bot Profile Kit", href: "#section-bot-profile-kit" },
  { id: "payments", label: "Payment Methods", href: "#section-payment-methods" },
  { id: "tickets", label: "Support Tickets", href: "#section-tickets" },
  { id: "alerts", label: "System Alerts", href: "#section-alerts" },
]);

export function renderAdminSidebar(logoSvg: string, activeId = "overview"): string {
  const navLinks = ADMIN_NAV_ITEMS.map((item) => {
    const isActive = item.id === activeId;
    return `<li><a class="admin-nav-link${isActive ? " is-active" : ""}" href="${escapeHtml(item.href)}" data-nav-id="${escapeHtml(item.id)}"${isActive ? ' aria-current="location"' : ""}>${escapeHtml(item.label)}</a></li>`;
  }).join("\n        ");

  return `<aside class="admin-sidebar" id="admin-sidebar" aria-label="Admin navigation">
    <a class="admin-sidebar-brand" href="#admin-header">
      <span class="admin-sidebar-logo">${logoSvg}</span>
      <span>
        <span class="admin-sidebar-title">Fast X Cash</span>
        <span class="admin-sidebar-sub">Operations Console</span>
      </span>
    </a>
    <nav aria-label="Primary sections">
      <ul class="admin-nav-list">
        ${navLinks}
      </ul>
    </nav>
    <div class="admin-sidebar-footer">
      <a class="admin-nav-link" href="/">← Public Website</a>
    </div>
  </aside>
  <div class="admin-sidebar-backdrop" id="admin-sidebar-backdrop" aria-hidden="true"></div>`;
}

export function renderAdminTopbar(options: {
  isAuthorized: boolean;
  activeLabel?: string;
}): string {
  const activeLabel = options.activeLabel || "Overview";
  const authLabel = options.isAuthorized ? "Authenticated Session" : "Preview Mode";

  return `<div class="admin-topbar" role="region" aria-label="Console controls">
    <div class="admin-topbar-left">
      <button type="button" class="admin-menu-btn" id="admin-menu-toggle" aria-expanded="false" aria-controls="admin-sidebar" aria-label="Open navigation menu">
        ☰ Menu
      </button>
      <div class="admin-breadcrumb">Fast X Cash / <strong id="admin-active-section">${escapeHtml(activeLabel)}</strong></div>
    </div>
    <div class="admin-topbar-right">
      <span class="badge" id="admin-session-badge">${escapeHtml(authLabel)}</span>
      ${
        options.isAuthorized
          ? `<form method="POST" action="/admin/logout" style="margin:0;"><button type="submit" class="btn btn-secondary" id="btn-topbar-signout" style="min-height:40px; padding:6px 12px; font-size:13px;">Sign Out</button></form>`
          : ""
      }
    </div>
  </div>`;
}

/**
 * Nonce-safe script for responsive navigation drawer:
 * - Toggles mobile sidebar before main content
 * - Closes on Escape, backdrop click, or link click
 * - Restores focus to the menu toggle button on close
 */
export function renderAdminShellScript(nonceAttr: string): string {
  return `<script${nonceAttr}>
  (function () {
    var shell = document.getElementById("admin-shell");
    var toggleBtn = document.getElementById("admin-menu-toggle");
    var backdrop = document.getElementById("admin-sidebar-backdrop");
    var sidebar = document.getElementById("admin-sidebar");
    var activeLabel = document.getElementById("admin-active-section");
    if (!shell || !toggleBtn || !sidebar) return;

    function setOpen(open, restoreFocus) {
      shell.classList.toggle("is-nav-open", open);
      toggleBtn.setAttribute("aria-expanded", open ? "true" : "false");
      toggleBtn.setAttribute("aria-label", open ? "Close navigation menu" : "Open navigation menu");
      if (open) {
        var firstLink = sidebar.querySelector("a");
        if (firstLink && typeof firstLink.focus === "function") firstLink.focus();
      } else if (restoreFocus && typeof toggleBtn.focus === "function") {
        toggleBtn.focus();
      }
    }

    toggleBtn.addEventListener("click", function () {
      var isOpen = shell.classList.contains("is-nav-open");
      setOpen(!isOpen, isOpen);
    });

    if (backdrop) {
      backdrop.addEventListener("click", function () {
        setOpen(false, true);
      });
    }

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && shell.classList.contains("is-nav-open")) {
        setOpen(false, true);
      }
    });

    var navLinks = sidebar.querySelectorAll(".admin-nav-link[data-nav-id]");
    navLinks.forEach(function (link) {
      link.addEventListener("click", function () {
        navLinks.forEach(function (el) {
          el.classList.remove("is-active");
          el.removeAttribute("aria-current");
        });
        link.classList.add("is-active");
        link.setAttribute("aria-current", "location");
        if (activeLabel) activeLabel.textContent = link.textContent || "Overview";
        if (shell.classList.contains("is-nav-open")) setOpen(false, false);
      });
    });
  })();
  </script>`;
}
