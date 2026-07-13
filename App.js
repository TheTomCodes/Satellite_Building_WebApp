import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import axios from "axios";
import { MapContainer, TileLayer, FeatureGroup, useMap } from "react-leaflet";
import { EditControl } from "react-leaflet-draw";
import { EsriProvider } from "leaflet-geosearch";
import { toPng } from "html-to-image";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import {
  LayoutDashboard, UploadCloud, Map as MapIcon,
  BarChart3, History, ShieldAlert, LogOut, Sun, Moon, User,
  Activity, Layers, Trash2, Eye, Satellite, Download, Mail,
  ChevronLeft, Search, Box, SunMedium, MapPin, FileText,
  Clock, TrendingUp, Users, CheckCircle, Globe, ClipboardList,
  UserCog, Key, Save, Zap, Calculator, AlertTriangle, RefreshCw
} from "lucide-react";

import "leaflet/dist/leaflet.css";
import "leaflet-draw/dist/leaflet.draw.css";
import "leaflet-geosearch/dist/geosearch.css";

import Login from "./Login";
import "./App.css";
import "./leafletFix";

// ─── Constants ────────────────────────────────────────────────────────────────
const API_BASE   = "http://127.0.0.1:8000";
const FLASK_BASE = "http://127.0.0.1:5000";
const POLL_USER  = 10000;
const POLL_ADMIN = 5000;

// ─── Sub-component: Map fly-to controller ─────────────────────────────────────
const MapController = ({ searchResult }) => {
  const map = useMap();
  useEffect(() => {
    if (searchResult) map.flyTo([searchResult.y, searchResult.x], 16);
  }, [searchResult, map]);
  return null;
};

// ─── Sub-component: Stat Card ─────────────────────────────────────────────────
const StatCard = ({ icon: Icon, label, value, variant = "blue" }) => (
  <div className={`hero-card ${variant}`}>
    <Icon size={32} color={`var(--accent-${variant === "blue" ? "blue" : "cyan"})`} />
    <div className="hero-data">
      <span className="hero-label">{label}</span>
      <span className="hero-value">{value ?? 0}</span>
    </div>
  </div>
);

// ─── Sub-component: Loading Spinner ───────────────────────────────────────────
const Spinner = ({ label = "Processing..." }) => (
  <div className="spinner-overlay">
    <div className="spinner-ring" />
    <p className="spinner-label">{label}</p>
  </div>
);

// ─── Sub-component: Toast Notification ────────────────────────────────────────
const Toast = ({ message, type, onClose }) => {
  useEffect(() => {
    const t = setTimeout(onClose, 3500);
    return () => clearTimeout(t);
  }, [onClose]);
  return (
    <div className={`toast toast-${type}`}>
      {type === "success" ? <CheckCircle size={16} /> : <AlertTriangle size={16} />}
      <span>{message}</span>
    </div>
  );
};

// ─── Main App ─────────────────────────────────────────────────────────────────
function App() {
  // Auth
  const [userId,   setUserId]   = useState(null);
  const [loggedIn, setLoggedIn] = useState(false);
  const [isAdmin,  setIsAdmin]  = useState(false);

  // UI
  const [activePage, setActivePage] = useState("dashboard");
  const [darkMode,   setDarkMode]   = useState(true);
  const [toast,      setToast]      = useState(null); // { message, type }
  const [loading,    setLoading]    = useState(false);

  // Detection
  const [detectionMode, setDetectionMode] = useState("building");
  const [image,         setImage]         = useState(null);
  const [preview,       setPreview]       = useState(null);
  const [detectedImage, setDetectedImage] = useState(null);
  const [totalCount,    setTotalCount]    = useState(0);
  const [potentialData, setPotentialData] = useState(null);

  // Data
  const [profile,   setProfile]   = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [history,   setHistory]   = useState([]);

  // Profile edit
  const [editUsername, setEditUsername] = useState("");
  const [editEmail,    setEditEmail]    = useState("");
  const [newPassword,  setNewPassword]  = useState("");
  const [updateLoading, setUpdateLoading] = useState(false);

  // Search
  const [searchQuery,    setSearchQuery]    = useState("");
  const [suggestions,    setSuggestions]    = useState([]);
  const [showDropdown,   setShowDropdown]   = useState(false);
  const [searchLocation, setSearchLocation] = useState(null);

  // Admin
  const [dashboard,   setDashboard]   = useState(null);
  const [users,       setUsers]       = useState([]);
  const [userHistory, setUserHistory] = useState([]);
  const [adminLoading, setAdminLoading] = useState(false);

  const provider = useRef(new EsriProvider());
  const mapRef   = useRef(null);

  // ── Toast helper ────────────────────────────────────────────────────────────
  const notify = useCallback((message, type = "success") => {
    setToast({ message, type });
  }, []);

  // ── Auth init ───────────────────────────────────────────────────────────────
  useEffect(() => {
    const token = localStorage.getItem("token");
    const id    = localStorage.getItem("user_id");
    if (token && id) {
      setUserId(id);
      setLoggedIn(true);
      setIsAdmin(id === "1" || id === 1);
    }
  }, []);

  const handleLoginSuccess = useCallback((id) => {
    setUserId(id);
    setLoggedIn(true);
    setIsAdmin(id === "1" || id === 1);
    setActivePage("dashboard");
  }, []);

  const handleLogout = useCallback(() => {
    localStorage.clear();
    setLoggedIn(false);
    setUserId(null);
    setIsAdmin(false);
    setProfile(null);
    setAnalytics(null);
    setHistory([]);
  }, []);

  // ── Data fetching ────────────────────────────────────────────────────────────
  const fetchData = useCallback(async () => {
    if (!userId) return;
    try {
      const [pRes, aRes, hRes] = await Promise.all([
        axios.get(`${API_BASE}/profile/${userId}`),
        axios.get(`${API_BASE}/analytics/${userId}`),
        axios.get(`${API_BASE}/history/${userId}`)
      ]);
      setProfile(pRes.data);
      setAnalytics(aRes.data);
      setHistory(hRes.data);
      setEditUsername(prev => prev || pRes.data.username);
      setEditEmail(prev   => prev || pRes.data.email);
    } catch (err) {
      console.error("Data refresh failed", err);
    }
  }, [userId]);

  const fetchAdminData = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const [dRes, uRes] = await Promise.all([
        axios.get(`${API_BASE}/admin/dashboard`),
        axios.get(`${API_BASE}/admin/users`)
      ]);
      setDashboard(dRes.data);
      setUsers(uRes.data);
    } catch (err) {
      console.error("Admin refresh failed", err);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!loggedIn) return;
    fetchData();
    const interval = setInterval(fetchData, POLL_USER);
    return () => clearInterval(interval);
  }, [userId, loggedIn, fetchData]);

  useEffect(() => {
    if (!isAdmin) return;
    if (!["admin", "reports", "dashboard"].includes(activePage)) return;
    fetchAdminData();
    const interval = setInterval(fetchAdminData, POLL_ADMIN);
    return () => clearInterval(interval);
  }, [isAdmin, activePage, fetchAdminData]);

  // ── Profile update ───────────────────────────────────────────────────────────
  const handleUpdateProfile = useCallback(async (e) => {
    e.preventDefault();
    setUpdateLoading(true);
    try {
      await axios.put(`${API_BASE}/update-profile/${userId}`, {
        username: editUsername,
        email:    editEmail,
        password: newPassword || undefined
      });
      notify("Profile updated successfully!", "success");
      fetchData();
      setNewPassword("");
    } catch {
      notify("Failed to update profile.", "error");
    } finally {
      setUpdateLoading(false);
    }
  }, [userId, editUsername, editEmail, newPassword, fetchData, notify]);

  // ── Map helpers ──────────────────────────────────────────────────────────────
  const cropMapImage = useCallback((base64, bounds, mapInstance, scale = 3) => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.src = base64;
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          const ctx    = canvas.getContext("2d");
          const nw     = mapInstance.latLngToContainerPoint(bounds.getNorthWest());
          const se     = mapInstance.latLngToContainerPoint(bounds.getSouthEast());
          const w = (se.x - nw.x) * scale;
          const h = (se.y - nw.y) * scale;
          canvas.width  = w;
          canvas.height = h;
          ctx.drawImage(img, nw.x * scale, nw.y * scale, w, h, 0, 0, w, h);
          resolve(canvas.toDataURL("image/png", 1.0));
        } catch (err) { reject(err); }
      };
      img.onerror = reject;
    });
  }, []);

  const downloadImage = useCallback(async (imageUrl, fileName = "detection-result.png") => {
    try {
      const response = await fetch(imageUrl);
      const blob     = await response.blob();
      const url      = window.URL.createObjectURL(blob);
      const link     = document.createElement("a");
      link.href      = url;
      link.download  = fileName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Download failed", err);
      notify("Download failed.", "error");
    }
  }, [notify]);

  const resetDetection = useCallback(() => {
    setDetectedImage(null);
    setPotentialData(null);
    setTotalCount(0);
  }, []);

  const navigateTo = useCallback((id) => {
    setActivePage(id);
    resetDetection();
  }, [resetDetection]);

  // ── Search ───────────────────────────────────────────────────────────────────
  const handleSearchInput = useCallback(async (e) => {
    const value = e.target.value;
    setSearchQuery(value);
    if (value.length > 2) {
      const results = await provider.current.search({ query: value });
      setSuggestions(results);
      setShowDropdown(true);
    } else {
      setSuggestions([]);
      setShowDropdown(false);
    }
  }, []);

  const handleSelectLocation = useCallback((loc) => {
    setSearchLocation(loc);
    setSearchQuery(loc.label);
    setShowDropdown(false);
    setSuggestions([]);
  }, []);

  const handleSearchSubmit = useCallback(async (e) => {
    if (e) e.preventDefault();
    if (!searchQuery) return;
    const results = await provider.current.search({ query: searchQuery });
    if (results?.length > 0) handleSelectLocation(results[0]);
  }, [searchQuery, handleSelectLocation]);

  // ── Detection pipeline (shared) ──────────────────────────────────────────────
  const processDetectionResponse = useCallback(async (res) => {
    if (detectionMode === "potential") setPotentialData(res.data.potential_analysis);
    setDetectedImage(res.data.image_url);
    setTotalCount(res.data.total_detections);
    await axios.post(`${API_BASE}/save-detection`, null, {
      params: {
        image_url:          res.data.image_url,
        buildings_detected: res.data.total_detections,
        user_id:            userId,
        detection_type:     res.data.mode_used
      }
    });
    fetchData();
  }, [detectionMode, userId, fetchData]);

  // ── Map detection ────────────────────────────────────────────────────────────
  const handleMapCreated = useCallback(async (e) => {
    const { layer }   = e;
    const mapInstance = layer._map;
    if (!mapRef.current) return;
    setLoading(true);
    const SCALE = 3;
    try {
      const fullCapture  = await toPng(mapRef.current, { cacheBust: true, pixelRatio: SCALE, quality: 1 });
      const bounds       = layer.getBounds();
      const croppedImage = await cropMapImage(fullCapture, bounds, mapInstance, SCALE);
      const blob         = await (await fetch(croppedImage)).blob();
      const formData     = new FormData();
      formData.append("image", blob, "hq_map.png");
      formData.append("mode",  detectionMode);
      const res = await axios.post(`${FLASK_BASE}/detect`, formData);
      await processDetectionResponse(res);
      mapInstance.removeLayer(layer);
    } catch {
      notify("Analysis failed. Please try again.", "error");
    } finally {
      setLoading(false);
    }
  }, [detectionMode, cropMapImage, processDetectionResponse, notify]);

  // ── Upload detection ─────────────────────────────────────────────────────────
  const handleUpload = useCallback(async () => {
    if (!image) return notify("Please select an image first.", "error");
    const formData = new FormData();
    formData.append("image", image);
    formData.append("mode",  detectionMode);
    try {
      setLoading(true);
      const response = await axios.post(`${FLASK_BASE}/detect`, formData);
      await processDetectionResponse(response);
    } catch {
      notify("AI processing error. Please retry.", "error");
    } finally {
      setLoading(false);
    }
  }, [image, detectionMode, processDetectionResponse, notify]);

  // ── Admin actions ────────────────────────────────────────────────────────────
  const loadUserHistory = useCallback(async (id) => {
    try {
      setAdminLoading(true);
      const res = await axios.get(`${API_BASE}/history/${id}`);
      setUserHistory(res.data);
      setActivePage("adminUserHistory");
    } catch {
      notify("Error loading user logs.", "error");
    } finally {
      setAdminLoading(false);
    }
  }, [notify]);

  const deleteUser = useCallback(async (id) => {
    if (!window.confirm("Permanently delete this officer?")) return;
    try {
      await axios.delete(`${API_BASE}/admin/delete-user/${id}`);
      setUsers(prev => prev.filter(u => u.id !== id));
      notify("Officer removed.", "success");
    } catch {
      notify("Action failed.", "error");
    }
  }, [notify]);

  // ── PDF Reports ──────────────────────────────────────────────────────────────

  // ─── HELPER: fetch a remote image URL and return a base64 data URL ───────────
  // This is needed because jsPDF cannot directly embed a URL — it needs base64.
  // We fetch the annotated image from Flask's /uploads/ endpoint,
  // draw it onto a canvas, and export it as base64 PNG for embedding.
  const fetchImageAsBase64 = useCallback((imageUrl) => {
    return new Promise((resolve, reject) => {
      const img        = new Image();
      img.crossOrigin  = "anonymous"; // required to avoid CORS canvas taint
      img.onload       = () => {
        try {
          const canvas  = document.createElement("canvas");
          canvas.width  = img.naturalWidth;
          canvas.height = img.naturalHeight;
          canvas.getContext("2d").drawImage(img, 0, 0);
          resolve(canvas.toDataURL("image/png"));
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = () => reject(new Error("Image load failed: " + imageUrl));
      img.src     = imageUrl;
    });
  }, []);

  // ─── Solar Potential PDF — now embeds the annotated detection image ──────────
  const generateSolarReport = useCallback(async () => {
    if (!potentialData) return;

    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const pageW = doc.internal.pageSize.getWidth();   // 210 mm
    const pageH = doc.internal.pageSize.getHeight();  // 297 mm

    // ── PAGE 1: Summary Report ─────────────────────────────────────────────────

    // Header bar
    doc.setFillColor(255, 140, 0);
    doc.rect(0, 0, pageW, 18, "F");

    doc.setFontSize(14);
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.text("BISAG-N SPACE ANALYTICS", 14, 8);
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.text("Solar Adoption Potential Report", 14, 14);

    // Report meta
    doc.setTextColor(80, 80, 80);
    doc.setFontSize(9);
    doc.text(`Generated by : ${profile?.username || "Officer"}`, 14, 26);
    doc.text(`Date & Time  : ${new Date().toLocaleString()}`, 14, 32);
    doc.text(`Detection Mode: Potential Analysis`, 14, 38);

    // Divider
    doc.setDrawColor(255, 140, 0);
    doc.setLineWidth(0.5);
    doc.line(14, 42, pageW - 14, 42);

    // Section title
    doc.setFontSize(11);
    doc.setTextColor(40, 40, 40);
    doc.setFont("helvetica", "bold");
    doc.text("Solar Potential Summary", 14, 50);

    // Stats table
    autoTable(doc, {
      startY: 54,
      head: [["Metric", "Value"]],
      body: [
        ["Total Buildings Scanned",    String(potentialData.total_buildings)],
        ["Buildings Without Solar",    String(potentialData.available_count)],
        ["Buildings With Solar",       String(potentialData.total_buildings - potentialData.available_count)],
        ["Estimated Total Roof Area",  `${potentialData.total_area_sqft} sq ft`],
        ["Estimated Solar Capacity",   `${potentialData.total_kw} kW`],
        ["Estimated Installation Cost", `INR ${potentialData.total_cost.toLocaleString()}`]
      ],
      theme: "striped",
      headStyles: {
        fillColor:  [255, 140, 0],
        textColor:  [255, 255, 255],
        fontStyle:  "bold",
        fontSize:   10
      },
      bodyStyles:      { fontSize: 9, textColor: [40, 40, 40] },
      alternateRowStyles: { fillColor: [255, 245, 230] },
      columnStyles: {
        0: { cellWidth: 100, fontStyle: "bold" },
        1: { cellWidth: 70,  halign: "right" }
      },
      margin: { left: 14, right: 14 }
    });

    // Technical summary section
    const summaryY = doc.lastAutoTable.finalY + 10;
    doc.setFontSize(11);
    doc.setFont("helvetica", "bold");
    doc.setTextColor(40, 40, 40);
    doc.text("Technical Summary", 14, summaryY);

    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(80, 80, 80);
    const notes = [
      "1. Analysis identifies all structures lacking existing photovoltaic installations.",
      "2. Roof area is derived from bounding box pixel dimensions using GSD = 0.3 m/px.",
      "3. Usable roof area is calculated at 70% of total detected roof surface.",
      "4. Solar capacity is estimated at 1 kW per 10 square metres of usable area.",
      "5. Cost estimates are based on INR 55,000 per kW including panels, inverters, and labour.",
      "6. Green-labelled buildings = No Solar (eligible). Blue-labelled = Solar Exist."
    ];
    notes.forEach((line, idx) => {
      doc.text(line, 14, summaryY + 8 + idx * 6);
    });

    // ── PAGE 2: Annotated Detection Image ──────────────────────────────────────
    // Only add the image page if a detected image URL is available.
    if (detectedImage) {
      doc.addPage();

      // Header bar on page 2
      doc.setFillColor(255, 140, 0);
      doc.rect(0, 0, pageW, 18, "F");
      doc.setFontSize(14);
      doc.setTextColor(255, 255, 255);
      doc.setFont("helvetica", "bold");
      doc.text("BISAG-N SPACE ANALYTICS", 14, 8);
      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");
      doc.text("Annotated Detection Image — Potential Analysis", 14, 14);

      doc.setTextColor(40, 40, 40);
      doc.setFontSize(11);
      doc.setFont("helvetica", "bold");
      doc.text("AI Detection Result", 14, 28);

      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(80, 80, 80);
      doc.text("Green box = No Solar (available for installation)   |   Blue box = Solar Exist", 14, 35);

      try {
        // Fetch the annotated image from Flask /uploads/ as base64
        const imgBase64 = await fetchImageAsBase64(detectedImage);

        // Calculate dimensions to fit the image within page margins
        // Available area: width = 182 mm (210 - 14*2), max height = 220 mm
        const maxImgW = pageW - 28;      // 182 mm
        const maxImgH = pageH - 60;      // 237 mm (leaves room for header + caption)

        // Get natural image dimensions from the base64
        const tempImg = new Image();
        await new Promise((res) => {
          tempImg.onload = res;
          tempImg.src    = imgBase64;
        });

        const naturalW = tempImg.naturalWidth  || 800;
        const naturalH = tempImg.naturalHeight || 600;

        // Scale to fit inside max bounds while preserving aspect ratio
        const aspectRatio = naturalW / naturalH;
        let imgW = maxImgW;
        let imgH = imgW / aspectRatio;
        if (imgH > maxImgH) {
          imgH = maxImgH;
          imgW = imgH * aspectRatio;
        }

        // Center the image horizontally on the page
        const imgX = (pageW - imgW) / 2;
        const imgY = 40;

        doc.addImage(imgBase64, "PNG", imgX, imgY, imgW, imgH);

        // Caption below the image
        const captionY = imgY + imgH + 6;
        doc.setFontSize(8);
        doc.setTextColor(120, 120, 120);
        doc.setFont("helvetica", "italic");
        doc.text(
          `Detection Image — Total Buildings: ${potentialData.total_buildings} | Available for Solar: ${potentialData.available_count} | Capacity: ${potentialData.total_kw} kW`,
          pageW / 2,
          captionY,
          { align: "center" }
        );

      } catch (imgErr) {
        // If image embedding fails, show a fallback message instead of crashing
        console.warn("Could not embed detection image in PDF:", imgErr);
        doc.setFontSize(10);
        doc.setTextColor(180, 60, 60);
        doc.text(
          "Detection image could not be embedded. Please download it separately.",
          14,
          50
        );
        doc.setTextColor(80, 80, 80);
        doc.setFontSize(9);
        doc.text(`Image URL: ${detectedImage}`, 14, 60);
      }
    }

    // ── Footer on all pages ────────────────────────────────────────────────────
    const totalPages = doc.internal.getNumberOfPages();
    for (let p = 1; p <= totalPages; p++) {
      doc.setPage(p);
      doc.setDrawColor(200, 200, 200);
      doc.setLineWidth(0.3);
      doc.line(14, pageH - 12, pageW - 14, pageH - 12);
      doc.setFontSize(7);
      doc.setTextColor(160, 160, 160);
      doc.setFont("helvetica", "normal");
      doc.text(
        "BISAG-N Space Analytics Platform  |  Confidential — For Official Use Only",
        14,
        pageH - 7
      );
      doc.text(`Page ${p} of ${totalPages}`, pageW - 14, pageH - 7, { align: "right" });
    }

    doc.save(`Solar_Potential_Report_${Date.now()}.pdf`);
  }, [potentialData, profile, detectedImage, fetchImageAsBase64]);

  // ─── System / Officer Performance PDF (unchanged logic, style improved) ───────
  const generatePDFReport = useCallback((targetUser = null) => {
    try {
      const doc     = new jsPDF();
      const pageW   = doc.internal.pageSize.getWidth();
      const pageH   = doc.internal.pageSize.getHeight();
      const dataSet = targetUser ? [targetUser] : users;
      const title   = targetUser
        ? `OFFICER REPORT: ${targetUser.username?.toUpperCase()}`
        : "BISAG-N SYSTEM ANALYTICS REPORT";
      const tableRows = dataSet.map(u => {
        const efficiency = ((u.total_buildings / (u.total_images || 1)) * 10).toFixed(1);
        return [`#${u.id}`, u.username, u.total_images, u.total_buildings, `${efficiency}%`];
      });

      doc.setFontSize(22);
      doc.setTextColor(0, 80, 80);
      doc.text(title, 14, 20);
      doc.setFontSize(10);
      doc.setTextColor(100);
      doc.text(`Report Generated On: ${new Date().toLocaleString()}`, 14, 28);
      doc.setDrawColor(0, 80, 80);
      doc.line(14, 32, 196, 32);
      doc.setTextColor(0);
      doc.setFontSize(12);
      doc.text(targetUser ? "Officer Statistics:" : "System Performance Summary:", 14, 42);
      doc.setFontSize(10);
      if (targetUser) {
        doc.text(`Total Scans   : ${targetUser.total_images}`,    20, 50);
        doc.text(`Total Objects : ${targetUser.total_buildings}`, 20, 56);
      } else {
        doc.text(`Total Satellite Image Scans : ${dashboard?.total_images_processed || 0}`, 20, 50);
        doc.text(`Total Objects Detected      : ${dashboard?.total_buildings_detected || 0}`, 20, 56);
      }
      autoTable(doc, {
        startY: 65,
        head: [["ID", "Username", "Scans Done", "Objects Found", "Efficiency"]],
        body: tableRows,
        theme: "grid",
        headStyles: { fillColor: [0, 80, 80], textColor: [255, 255, 255] },
        styles:     { fontSize: 9 }
      });

      // Footer
      doc.setDrawColor(200, 200, 200);
      doc.setLineWidth(0.3);
      doc.line(14, pageH - 12, pageW - 14, pageH - 12);
      doc.setFontSize(7);
      doc.setTextColor(160, 160, 160);
      doc.text(
        "BISAG-N Space Analytics Platform  |  Confidential — For Official Use Only",
        14,
        pageH - 7
      );

      doc.save(targetUser ? `Report_${targetUser.username}.pdf` : `System_Report_${Date.now()}.pdf`);
    } catch (err) {
      console.error("PDF Error:", err);
      notify("Error generating PDF.", "error");
    }
  }, [users, dashboard, notify]);

  // ── Derived / memoised ───────────────────────────────────────────────────────
  const typeBadgeClass = useMemo(() => ({
    solar:     "solar-bg",
    potential: "potential-bg",
    building:  "building-bg"
  }), []);

  // ─────────────────────────────────────────────────────────────────────────────
  // ── Sub-components (defined here to access closure state) ────────────────────
  // ─────────────────────────────────────────────────────────────────────────────

  const ModeSwitcher = () => (
    <div className="mode-switcher">
      {[
        { id: "building",  label: "Building",  Icon: Box },
        { id: "solar",     label: "Solar",     Icon: SunMedium },
        { id: "potential", label: "Potential", Icon: Zap }
      ].map(({ id, label, Icon }) => (
        <button
          key={id}
          className={`mode-btn ${id === "potential" ? "potential-btn" : ""} ${detectionMode === id ? "active" : ""}`}
          onClick={() => { setDetectionMode(id); resetDetection(); }}
        >
          <Icon size={14} /> {label}
        </button>
      ))}
    </div>
  );

  const NavItem = ({ id, icon: Icon, label }) => (
    <li className={activePage === id ? "nav-active" : ""} onClick={() => navigateTo(id)}>
      <Icon size={20} /><span>{label}</span>
    </li>
  );

  const DetectionResult = () => (
    <>
      {detectedImage && (
        <div className="glass-card result-container">
          <div className="result-header">
            <h4>
              Detections ({detectionMode.toUpperCase()}):&nbsp;
              <span className="result-count">{totalCount}</span>
            </h4>
            <button
              className="primary-ui-btn btn-inline"
              onClick={() => downloadImage(detectedImage)}
            >
              <Download size={14} /> Download
            </button>
          </div>
          <img src={detectedImage} className="preview-fluid" alt="detection result" />
        </div>
      )}

      {potentialData && detectionMode === "potential" && (
        <div className="glass-card potential-summary-card">
          <div className="potential-header">
            <Calculator size={24} color="var(--accent-cyan)" />
            <h3>Solar Adoption Analytics</h3>
            <button
              className="primary-ui-btn btn-inline"
              onClick={generateSolarReport}
            >
              <Download size={14} /> PDF Report
            </button>
          </div>
          <div className="stats-row">
            {[
              { label: "Available Roofs",    value: potentialData.available_count },
              { label: "Total Roof Area",    value: `${potentialData.total_area_sqft} sqft` },
              { label: "Potential Capacity", value: `${potentialData.total_kw} kW` },
              { label: "Est. Cost",          value: `INR ${potentialData.total_cost.toLocaleString()}` }
            ].map(({ label, value }) => (
              <div key={label} className="stat-item">
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );

  const HistoryTable = ({ historyData }) => (
    <div className="glass-card table-wrapper">
      {historyData.length === 0 ? (
        <div className="empty-state">
          <History size={48} opacity={0.3} />
          <p>No scan history yet.</p>
        </div>
      ) : (
        <table className="space-table">
          <thead>
            <tr>
              <th>Imagery</th>
              <th>Detection Type</th>
              <th>Count</th>
              <th>Date &amp; Time</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {historyData.map((item, i) => {
              const type = item.detection_type || "building";
              return (
                <tr key={i} className="table-row-anim" style={{ animationDelay: `${i * 30}ms` }}>
                  <td>
                    <img
                      src={item.image_url}
                      alt="thumb"
                      className="table-img-thumb"
                    />
                  </td>
                  <td>
                    <span className={`type-badge ${typeBadgeClass[type] || "building-bg"}`}>
                      {type === "solar"     ? <SunMedium size={12} /> :
                       type === "potential" ? <Zap size={12} /> :
                                             <Box size={12} />}
                      {type.toUpperCase()}
                    </span>
                  </td>
                  <td><span className="unit-badge">{item.buildings_detected}</span></td>
                  <td>{new Date(item.date || item.created_at).toLocaleString()}</td>
                  <td>
                    <div className="action-group">
                      <button
                        className="btn-icon-ui"
                        title="View"
                        onClick={() => window.open(item.image_url, "_blank")}
                      >
                        <Eye size={15} />
                      </button>
                      <button
                        className="btn-icon-ui"
                        title="Download"
                        onClick={() => downloadImage(item.image_url)}
                      >
                        <Download size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );

  // ─────────────────────────────────────────────────────────────────────────────
  // ── Render guard ─────────────────────────────────────────────────────────────
  // ─────────────────────────────────────────────────────────────────────────────
  if (!loggedIn)
    return <Login setLoggedIn={setLoggedIn} setUserId={handleLoginSuccess} />;

  // ─────────────────────────────────────────────────────────────────────────────
  // ── Main render ──────────────────────────────────────────────────────────────
  // ─────────────────────────────────────────────────────────────────────────────
  return (
    <div className={`app-root ${darkMode ? "dark-mode" : "light-mode"}`}>

      {/* Toast */}
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}

      {/* Global AI loading overlay */}
      {loading && <Spinner label="AI Processing…" />}

      {/* ── Sidebar ─────────────────────────────────────────────────────────── */}
      <aside className="app-sidebar">
        <div className="sidebar-brand">
          <Satellite size={32} className="brand-logo" />
          <div className="brand-text">
            <h1>BISAG-N</h1>
            <p>Space Analytics</p>
          </div>
        </div>

        {profile && (
          <div className="user-profile-card">
            <div className="user-avatar"><User size={24} /></div>
            <div className="user-info">
              <h3>{profile.username}</h3>
              <p><Mail size={12} /> {profile.email}</p>
            </div>
            <div className="user-tag">{isAdmin ? "Admin" : "Officer"}</div>
          </div>
        )}

        <nav className="sidebar-navigation">
          <ul>
            <NavItem id="dashboard"  icon={LayoutDashboard} label="Overview"       />
            <NavItem id="upload"     icon={UploadCloud}     label="AI Detection"   />
            <NavItem id="map"        icon={MapIcon}         label="GIS Targeting"  />
            <NavItem id="history"    icon={History}         label="History Logs"   />
            {!isAdmin && <NavItem id="userReports" icon={ClipboardList} label="My Reports" />}
            <NavItem id="profile"    icon={UserCog}         label="Manage Profile" />
            {isAdmin && (
              <>
                <NavItem id="admin"   icon={ShieldAlert} label="Admin Panel"    />
                <NavItem id="reports" icon={FileText}    label="System Reports" />
              </>
            )}
          </ul>
        </nav>

        <div className="sidebar-actions">
          <button className="theme-toggle-btn" onClick={() => setDarkMode(d => !d)}>
            {darkMode ? <Sun size={18} /> : <Moon size={18} />}
            {darkMode ? "Light Mode" : "Dark Mode"}
          </button>
          <button className="logout-action-btn" onClick={handleLogout}>
            <LogOut size={18} /> Logout
          </button>
        </div>
      </aside>

      {/* ── Main ────────────────────────────────────────────────────────────── */}
      <main className="app-main">
        <header className="main-header">
          <div className="page-title">
            <h2>{activePage.toUpperCase()}</h2>
            <div className="status-indicator">
              <span className={`live-dot ${loading ? "busy" : ""}`} />
              {loading ? " AI Processing…" : " System Ready"}
            </div>
          </div>
          {activePage !== "dashboard" && (
            <button className="back-dash-btn" onClick={() => navigateTo("dashboard")}>
              <ChevronLeft size={18} /> Back
            </button>
          )}
        </header>

        <section className="main-content">

          {/* ── Dashboard ─────────────────────────────────────────────────── */}
          {activePage === "dashboard" && (
            <div className="dashboard-page-wrapper">
              <div className="animated-bg-container">
                <Satellite className="floating-satellite" size={120} />
                <h1 className="bg-title-glow">BISAG-N</h1>
                <h2 className="bg-subtitle-glow">Intelligence System</h2>
              </div>
              <div className="dashboard-hero" style={{ position: "relative", zIndex: 2 }}>
                <StatCard icon={Activity} label="Total Scans"   value={analytics?.total_images_processed} variant="blue" />
                <StatCard icon={Layers}   label="Total Objects" value={analytics?.total_buildings_detected} variant="cyan" />
              </div>
            </div>
          )}

          {/* ── Upload / AI Detection ─────────────────────────────────────── */}
          {activePage === "upload" && (
            <div className="upload-section">
              <div className="glass-card">
                <div className="card-topbar">
                  <h3>Upload Satellite Imagery</h3>
                  <ModeSwitcher />
                </div>

                <input
                  type="file"
                  id="f-in"
                  accept="image/*"
                  hidden
                  onChange={(e) => {
                    if (!e.target.files[0]) return;
                    setImage(e.target.files[0]);
                    setPreview(URL.createObjectURL(e.target.files[0]));
                    resetDetection();
                  }}
                />
                <label htmlFor="f-in" className="modern-dropzone">
                  {preview
                    ? <img src={preview} className="preview-fluid" alt="preview" />
                    : (
                      <div className="dz-placeholder">
                        <UploadCloud size={48} />
                        <p>Click or drag satellite image here</p>
                        <span>Supports JPG, PNG, TIFF</span>
                      </div>
                    )
                  }
                </label>

                <button
                  className="primary-ui-btn"
                  onClick={handleUpload}
                  disabled={loading || !image}
                >
                  {loading
                    ? <><RefreshCw size={16} className="spin" /> Running AI…</>
                    : `Run ${detectionMode.charAt(0).toUpperCase() + detectionMode.slice(1)} Detection`
                  }
                </button>
              </div>

              <DetectionResult />
            </div>
          )}

          {/* ── GIS Map ───────────────────────────────────────────────────── */}
          {activePage === "map" && (
            <div className="gis-wrapper">
              {/* Search bar */}
              <div className="google-search-container">
                <div className="glass-card search-container-ui">
                  <form className="search-box-form" onSubmit={handleSearchSubmit}>
                    <Search size={20} className="search-icon-ui" />
                    <input
                      type="text"
                      placeholder="Search a location…"
                      value={searchQuery}
                      onChange={handleSearchInput}
                      onFocus={() => suggestions.length > 0 && setShowDropdown(true)}
                    />
                  </form>
                  <ModeSwitcher />

                  {showDropdown && suggestions.length > 0 && (
                    <div className="search-dropdown-list glass-card">
                      {suggestions.map((loc, idx) => (
                        <div
                          key={idx}
                          className="search-item"
                          onClick={() => handleSelectLocation(loc)}
                        >
                          <MapPin size={16} className="pin-icon" />
                          <span className="item-label">{loc.label}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Map */}
              <div
                className="glass-card map-view"
                ref={mapRef}
                style={{ height: "600px", padding: 0, overflow: "hidden" }}
              >
                <MapContainer
                  center={[23.0225, 72.5714]}
                  zoom={13}
                  style={{ height: "100%", width: "100%" }}
                >
                  <TileLayer url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}" />
                  <TileLayer url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}" opacity={0.8} />
                  <MapController searchResult={searchLocation} />
                  <FeatureGroup>
                    <EditControl
                      position="topright"
                      onCreated={handleMapCreated}
                      draw={{ rectangle: true, polygon: false, marker: false, circle: false, polyline: false }}
                    />
                  </FeatureGroup>
                </MapContainer>
              </div>

              {/* Potential overlay */}
              {potentialData && detectionMode === "potential" && (
                <div className="map-potential-overlay glass-card">
                  <h4>Area Analysis Complete</h4>
                  <p>Available Roofs: <strong>{potentialData.available_count}</strong></p>
                  <p>Potential: <strong>{potentialData.total_kw} kW</strong></p>
                  <button className="primary-ui-btn" onClick={generateSolarReport}>
                    <Download size={14} /> Download Report
                  </button>
                </div>
              )}

              <DetectionResult />
            </div>
          )}

          {/* ── History ───────────────────────────────────────────────────── */}
          {activePage === "history" && <HistoryTable historyData={history} />}

          {/* ── My Reports (non-admin) ────────────────────────────────────── */}
          {activePage === "userReports" && (
            <div className="reports-wrapper">
              <div className="glass-card report-header-card">
                <div className="report-header-inner">
                  <div>
                    <h2 className="report-title">My Performance Report</h2>
                    <p className="report-sub">Individual scan history and efficiency data</p>
                  </div>
                  <button
                    className="primary-ui-btn btn-inline"
                    onClick={() =>
                      generatePDFReport({
                        id:              userId,
                        username:        profile?.username,
                        total_images:    analytics?.total_images_processed,
                        total_buildings: analytics?.total_buildings_detected
                      })
                    }
                  >
                    <Download size={18} /> Download My Report
                  </button>
                </div>
              </div>
              <HistoryTable historyData={history} />
            </div>
          )}

          {/* ── Profile ───────────────────────────────────────────────────── */}
          {activePage === "profile" && (
            <div className="profile-manage-container">
              <div className="glass-card profile-card-ui">
                <div className="profile-avatar-block">
                  <div className="profile-avatar-ring">
                    <User size={50} color="white" />
                  </div>
                  <h2 className="profile-heading">Manage Account</h2>
                  <p className="profile-id">
                    Officer ID: <span className="accent-text">#{userId}</span>
                  </p>
                </div>

                <form onSubmit={handleUpdateProfile} className="profile-form">
                  {[
                    { label: "Officer Name",        icon: User, type: "text",     value: editUsername, setter: setEditUsername, required: true  },
                    { label: "Communication Email", icon: Mail, type: "email",    value: editEmail,    setter: setEditEmail,    required: true  },
                    { label: "Update Password",     icon: Key,  type: "password", value: newPassword,  setter: setNewPassword,  required: false, placeholder: "Enter new password to change" }
                  ].map(({ label, icon: Icon, type, value, setter, required, placeholder }) => (
                    <div key={label} className="input-group-ui">
                      <label>
                        <Icon size={16} /> {label}
                      </label>
                      <input
                        type={type}
                        value={value}
                        onChange={e => setter(e.target.value)}
                        required={required}
                        placeholder={placeholder || ""}
                      />
                    </div>
                  ))}

                  <button
                    type="submit"
                    className="primary-ui-btn"
                    disabled={updateLoading}
                  >
                    {updateLoading
                      ? <><Activity className="spin" size={18} /> Synchronizing…</>
                      : <><Save size={18} /> Update Credentials</>
                    }
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* ── Admin Panel ───────────────────────────────────────────────── */}
          {activePage === "admin" && (
            <div className="admin-container">
              <div className="dashboard-hero" style={{ marginBottom: 20 }}>
                <StatCard icon={Users}    label="Total Officers" value={dashboard?.total_users}             variant="blue" />
                <StatCard icon={Activity} label="System Scans"   value={dashboard?.total_images_processed} variant="cyan" />
              </div>

              <div className="glass-card table-wrapper">
                {adminLoading ? (
                  <div className="empty-state"><RefreshCw size={32} className="spin" /></div>
                ) : (
                  <table className="space-table">
                    <thead>
                      <tr>
                        <th>UID</th>
                        <th>Officer</th>
                        <th>Scans</th>
                        <th>Detections</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {users.map(u => (
                        <tr key={u.id} className="table-row-anim">
                          <td><span className="unit-badge">#{u.id}</span></td>
                          <td><strong>{u.username}</strong></td>
                          <td>{u.total_images}</td>
                          <td>{u.total_buildings}</td>
                          <td>
                            <div className="action-group">
                              <button className="btn-icon-ui"        title="View logs"   onClick={() => loadUserHistory(u.id)}><Eye    size={15} /></button>
                              <button className="btn-icon-ui danger" title="Delete user" onClick={() => deleteUser(u.id)}><Trash2 size={15} /></button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}

          {/* ── Admin User History ────────────────────────────────────────── */}
          {activePage === "adminUserHistory" && (
            <div>
              <div className="glass-card" style={{ marginBottom: 16, padding: "16px 24px", display: "flex", alignItems: "center", gap: 12 }}>
                <History size={20} color="var(--accent-cyan)" />
                <h3 style={{ margin: 0 }}>Officer Scan History</h3>
              </div>
              <HistoryTable historyData={userHistory} />
            </div>
          )}

          {/* ── System Reports (admin) ────────────────────────────────────── */}
          {activePage === "reports" && (
            <div className="reports-wrapper">
              <div className="glass-card report-header-card">
                <div className="report-header-inner">
                  <div>
                    <h2 className="report-title">Analytical Intelligence Report</h2>
                    <p className="report-sub">Official system-wide performance and productivity data</p>
                  </div>
                  <button
                    className="primary-ui-btn btn-inline"
                    onClick={() => generatePDFReport()}
                  >
                    <Download size={18} /> Generate Full System PDF
                  </button>
                </div>
              </div>

              <div className="dashboard-hero">
                <StatCard icon={Activity} label="Total Images Scanned" value={dashboard?.total_images_processed} variant="blue" />
                <StatCard icon={Layers}   label="Total Valid Objects"   value={dashboard?.total_buildings_detected} variant="cyan" />
              </div>

              <HistoryTable historyData={history} />
            </div>
          )}

        </section>
      </main>
    </div>
  );
}

export default App;