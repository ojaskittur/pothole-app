import api from "./api";

export interface Pothole {
  id: number;
  bbox: number[];
  conf: number;
  // Depth
  depth_m: number;
  mean_depth_m: number;
  max_depth_m: number;
  mean_depth_mm: number;
  max_depth_mm: number;
  // Volume
  volume_m3: number;
  volume_litres: number;
  volume_cm3: number;
  // Area
  area_m2: number;
  area_cm2: number;
  // Severity
  severity: string;
  severity_raw: string;
  severity_score: number;
  // Cost
  cost_estimate_inr: number;
  grand_total_inr: number;
  grand_total_usd: number;
  // BoQ breakdown
  layers: { layer: string; qty_kg: number; rate_kg: number; cost_inr: number }[];
  equipment: { item: string; cost: number }[];
  labour: { item: string; cost: number }[];
  mat_total_inr: number;
  eq_total_inr: number;
  lab_total_inr: number;
  mobilisation_inr: number;
  overhead_inr: number;
  gst_inr: number;
  // Legacy
  pdv: number;
}

export interface Detection {
  id: string;
  status: string;
  total_potholes: number;
  severity_summary: string;
  total_cost_estimate: number;
  image_url: string;
  result: {
    potholes: Pothole[];
    total_volume_m3: number;
    processing_time_ms?: number;
    stub?: boolean;
  } | null;
  location_lat: number | null;
  location_lng: number | null;
  created_at: string;
}

export interface DetectionListResponse {
  items: Detection[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export interface Report {
  id: string;
  detection_id: string;
  report_data: {
    title: string;
    generated_at: string;
    summary: {
      total_potholes: number;
      severity_breakdown: Record<string, number>;
      total_volume_m3: number;
      total_cost_estimate_inr: number;
      cost_breakdown?: {
        materials_inr: number;
        equipment_inr: number;
        labour_inr: number;
        grand_total_inr: number;
      };
    };
    potholes: Pothole[];
    recommendations: string[];
  };
  generated_at: string;
}

export const detectionService = {
  upload: async (
    imageUri: string,
    locationLat?: number,
    locationLng?: number
  ): Promise<Detection> => {
    const formData = new FormData();
    const filename = imageUri.split("/").pop() || "image.jpg";
    const match = /\.(\w+)$/.exec(filename);
    const ext = match ? match[1].toLowerCase() : "jpg";

    const mimeMap: Record<string, string> = {
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
      heic: "image/heic",
      heif: "image/heif",
      webp: "image/webp",
    };
    const type = mimeMap[ext] || "image/jpeg";

    formData.append("image", {
      uri: imageUri,
      name: filename,
      type,
    } as any);

    if (locationLat !== undefined) {
      formData.append("location_lat", locationLat.toString());
    }
    if (locationLng !== undefined) {
      formData.append("location_lng", locationLng.toString());
    }

    const response = await api.post("/detections/upload", formData, {
      headers: { "Content-Type": "multipart/form-data" },
      timeout: 120000, // 2 min timeout for ML inference
    });
    return response.data;
  },

  list: async (
    page: number = 1,
    limit: number = 10,
    severity?: string
  ): Promise<DetectionListResponse> => {
    const params: any = { page, limit };
    if (severity) params.severity = severity;
    const response = await api.get("/detections/", { params });
    return response.data;
  },

  get: async (id: string): Promise<Detection> => {
    const response = await api.get(`/detections/${id}`);
    return response.data;
  },

  getImageUrl: (id: string): string => {
    return `${api.defaults.baseURL}/detections/${id}/image`;
  },

  delete: async (id: string): Promise<void> => {
    await api.delete(`/detections/${id}`);
  },

  generateReport: async (detectionId: string): Promise<Report> => {
    const response = await api.post(`/reports/generate/${detectionId}`);
    return response.data;
  },

  getReport: async (reportId: string): Promise<Report> => {
    const response = await api.get(`/reports/${reportId}`);
    return response.data;
  },

  getReportByDetection: async (detectionId: string): Promise<Report> => {
    const response = await api.get(`/reports/detection/${detectionId}`);
    return response.data;
  },
};
