import { useEffect, useRef } from "react";
import {
  HubConnection,
  HubConnectionBuilder,
  LogLevel,
} from "@microsoft/signalr";
import { useNavigate } from "react-router-dom";
import { useAuthStore } from "@/stores/authStore";
import { queryClient } from "@/lib/queryClient";
import { PATHS } from "@/constants/paths";
import { toast } from "@/components/ui/toast";
import { showNotificationToast } from "@/utils/notificationToast";
import type {
  NotificationDto,
  ApplicationCounterPayload,
} from "@/types/notification";

export function useSignalRNotification() {
  const navigate = useNavigate();
  const accessToken = useAuthStore((state) => state.accessToken);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const connectionRef = useRef<HubConnection | null>(null);

  useEffect(() => {
    if (!isAuthenticated || !accessToken) {
      if (connectionRef.current) {
        connectionRef.current.stop().catch(() => {});
        connectionRef.current = null;
      }
      return;
    }

    const rawBaseUrl =
      import.meta.env.VITE_API_BASE_URL || "http://localhost:5190";
    const origin = rawBaseUrl
      .replace(/\/api\/v1\/?$/, "")
      .replace(/\/+$/, "");
    const hubUrl = `${origin}/hubs/notifications`;

    const connection = new HubConnectionBuilder()
      .withUrl(hubUrl, {
        accessTokenFactory: () => useAuthStore.getState().accessToken || "",
      })
      .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
      .configureLogging(LogLevel.Warning)
      .build();

    connectionRef.current = connection;
    let counterDebounceTimer: ReturnType<typeof setTimeout> | null = null;

    const invalidateApplicationQueries = () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      queryClient.invalidateQueries({
        queryKey: ["companies", "applications"],
      });
      queryClient.invalidateQueries({
        queryKey: ["job-postings", "applications"],
      });
      queryClient.invalidateQueries({
        queryKey: ["recruiter", "all-applications"],
      });
    };

    // Lắng nghe sự kiện phát thông báo thời gian thực từ Backend
    connection.on(
      "ReceiveNotification",
      (notification: NotificationDto) => {
        // Prefix ["notifications"] đã bao phủ cả ["notifications", "unread-count"]
        queryClient.invalidateQueries({ queryKey: ["notifications"] });

        if (notification.type === "JobApplicationReceived") {
          invalidateApplicationQueries();
        } else if (notification.type === "ApplicationStatusUpdate") {
          queryClient.invalidateQueries({ queryKey: ["applications"] });
        } else if (notification.type === "CompanyInvitation") {
          queryClient.invalidateQueries({ queryKey: ["company-invitations"] });
          queryClient.invalidateQueries({ queryKey: ["companies"] });
        } else if (notification.type === "CompanyJoinRequest") {
          queryClient.invalidateQueries({ queryKey: ["companies"] });
        } else if (
          notification.type === "CompanyNewJobPosting" ||
          notification.type === "SystemAlert" ||
          notification.type === "JobRecommendation"
        ) {
          queryClient.invalidateQueries({ queryKey: ["job-postings"] });
          queryClient.invalidateQueries({ queryKey: ["companies"] });
        }

        // Hiển thị interactive Toast Popup
        showNotificationToast(notification, navigate);
      },
    );

    // Lắng nghe sự kiện bão ứng tuyển (burst counter delta)
    connection.on(
      "ApplicationCounterUpdated",
      (_payload: ApplicationCounterPayload) => {
        if (counterDebounceTimer) {
          clearTimeout(counterDebounceTimer);
        }
        // Gom nhịp invalidate khi nhận nhiều cập nhật liên tiếp trong burst window
        counterDebounceTimer = setTimeout(() => {
          counterDebounceTimer = null;
          invalidateApplicationQueries();
        }, 1000);
      },
    );

    // Lắng nghe sự kiện ép đăng xuất tức thì khi Admin khóa hoặc vô hiệu hóa tài khoản
    connection.on(
      "AccountStatusRevoked",
      (payload?: { status?: string; reason?: string }) => {
        const reasonText = payload?.reason?.trim();
        toast.add({
          type: "error",
          title: "Tài khoản đã bị khóa",
          description: reasonText
            ? `Phiên đăng nhập đã kết thúc. Lý do: ${reasonText}`
            : "Tài khoản của bạn đã bị quản trị viên khóa hoặc vô hiệu hóa.",
        });

        useAuthStore.getState().clearAuth();
        queryClient.clear();
        navigate(PATHS.SIGN_IN, { replace: true });
      },
    );

    // Lắng nghe sự kiện đồng bộ dữ liệu real-time trên các màn hình Admin
    connection.on("AdminDataUpdated", () => {
      queryClient.invalidateQueries({ queryKey: ["admin"] });
    });

    // Khởi động kết nối
    connection.start().catch((err) => {
      console.warn("SignalR Notification Hub connection warning:", err);
    });

    return () => {
      if (counterDebounceTimer) {
        clearTimeout(counterDebounceTimer);
      }
      connection.stop().catch(() => {});
      connectionRef.current = null;
    };
  }, [isAuthenticated, accessToken, navigate]);
}

