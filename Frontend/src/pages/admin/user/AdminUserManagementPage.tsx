import { useState, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { createColumnHelper } from "@tanstack/react-table";
import {
  Search,
  X,
  RotateCw,
  Clock,
  CheckCircle2,
  Lock,
  Unlock,
  AlertTriangle,
  ChevronDown,
  ShieldCheck,
  Shield,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import dayjs from "dayjs";
import "dayjs/locale/vi";

import { Select } from "@animate-ui/react/primitives/base-ui/select";
import {
  Button,
  DashboardPagination,
  DataTable,
  type DataTableFeatures,
  TableSkeleton,
} from "@/components/common";
import { UserAvatar } from "@/components/common/UserAvatar";
import { EmptyStreet } from "@/assets/images/decoration";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  useAdminUsers,
  useUpdateUserStatus,
  useAdminDashboardOverview,
} from "@/hooks/queries/useAdmin";
import { useAuthStore } from "@/stores/authStore";
import type { AdminUserItem } from "@/types/admin";
import { cn } from "@/lib/utils";

dayjs.locale("vi");

type RoleTabKey = "ALL" | "Candidate" | "Recruiter" | "Admin";

interface RoleTabConfig {
  key: RoleTabKey;
  label: string;
}

const ROLE_TABS: RoleTabConfig[] = [
  { key: "ALL", label: "Tất cả vai trò" },
  { key: "Candidate", label: "Ứng viên" },
  { key: "Recruiter", label: "Nhà tuyển dụng" },
  { key: "Admin", label: "Quản trị viên" },
];

const STATUS_OPTIONS = [
  { value: "ALL", label: "Tất cả trạng thái" },
  { value: "Active", label: "Đang hoạt động" },
  { value: "Locked", label: "Đã bị khóa" },
];

const ROLE_BADGE_CONFIG: Record<string, { label: string; badgeClass: string }> =
  {
    Admin: {
      label: "Quản trị viên",
      badgeClass: "bg-primary/10 text-primary border-primary/20",
    },
    Recruiter: {
      label: "Nhà tuyển dụng",
      badgeClass: "bg-status-info/10 text-status-info border-status-info/20",
    },
    Candidate: {
      label: "Ứng viên",
      badgeClass: "bg-secondary-light/60 text-primary-dark border-secondary/60",
    },
  };

const STATUS_BADGE_CONFIG: Record<
  string,
  { label: string; badgeClass: string; icon: typeof CheckCircle2 }
> = {
  Active: {
    label: "Hoạt động",
    badgeClass:
      "bg-status-success/10 text-status-success border-status-success/20",
    icon: CheckCircle2,
  },
  Locked: {
    label: "Bị khóa",
    badgeClass: "bg-status-error/10 text-status-error border-status-error/20",
    icon: Lock,
  },
  Inactive: {
    label: "Ngừng hoạt động",
    badgeClass: "bg-bg text-text-muted border-border",
    icon: Clock,
  },
};

const columnHelper = createColumnHelper<DataTableFeatures, AdminUserItem>();

export default function AdminUserManagementPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const currentUser = useAuthStore((s) => s.user);

  // Đọc params từ URL
  const activeRoleTab = (searchParams.get("role") || "ALL") as RoleTabKey;
  const activeStatus = searchParams.get("status") || "ALL";
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
  const search = searchParams.get("search") || "";
  const pageSize = 10;

  // Local state cho search input
  const [searchInput, setSearchInput] = useState(search);

  // Dialog xác nhận Khóa tài khoản
  const [lockTarget, setLockTarget] = useState<AdminUserItem | null>(null);
  const [lockReason, setLockReason] = useState("");
  const [lockReasonError, setLockReasonError] = useState<string | null>(null);

  // Dialog xác nhận Mở khóa tài khoản
  const [unlockTarget, setUnlockTarget] = useState<AdminUserItem | null>(null);

  const updateUserStatusMutation = useUpdateUserStatus();

  // Lấy tổng quan số lượng
  const { data: overview } = useAdminDashboardOverview();

  // Xác định params query
  const queryRole = activeRoleTab === "ALL" ? undefined : activeRoleTab;
  const queryStatus = activeStatus === "ALL" ? undefined : activeStatus;

  // Query danh sách người dùng
  const {
    data: pagedResponse,
    isLoading,
    isRefetching,
    refetch,
  } = useAdminUsers({
    role: queryRole,
    status: queryStatus,
    search: search || undefined,
    page,
    pageSize,
  });

  const users = pagedResponse?.data ?? [];
  const meta = pagedResponse?.meta;
  const totalItems = meta?.totalItems ?? 0;
  const totalPages = meta?.totalPages ?? 1;

  // Cập nhật URL search params an toàn
  const updateParams = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([key, val]) => {
      if (val === null || val === "" || val === "ALL") {
        next.delete(key);
      } else {
        next.set(key, val);
      }
    });
    setSearchParams(next);
  };

  const handleRoleTabChange = (roleKey: RoleTabKey) => {
    updateParams({ role: roleKey, page: "1" });
  };

  const handleStatusChange = (statusValue: string) => {
    updateParams({ status: statusValue, page: "1" });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateParams({ search: searchInput.trim(), page: "1" });
  };

  const handleClearSearch = () => {
    setSearchInput("");
    updateParams({ search: null, page: "1" });
  };

  const handleClearAllFilters = () => {
    setSearchInput("");
    setSearchParams(new URLSearchParams());
  };

  // Xác nhận khóa tài khoản
  const handleConfirmLock = async () => {
    if (!lockTarget) return;

    const trimmedReason = lockReason.trim();
    if (trimmedReason.length === 0) {
      setLockReasonError("Vui lòng nhập lý do khóa tài khoản.");
      return;
    }
    if (trimmedReason.length < 5) {
      setLockReasonError("Lý do khóa tài khoản phải có ít nhất 5 ký tự.");
      return;
    }

    try {
      setLockReasonError(null);
      await updateUserStatusMutation.mutateAsync({
        id: lockTarget.id,
        payload: {
          status: "Locked",
          reason: trimmedReason,
        },
      });
      setLockTarget(null);
      setLockReason("");
      setLockReasonError(null);
    } catch {
      // Toast error đã được xử lý tự động trong mutation hook
    }
  };

  // Xác nhận mở khóa tài khoản
  const handleConfirmUnlock = async () => {
    if (!unlockTarget) return;
    try {
      await updateUserStatusMutation.mutateAsync({
        id: unlockTarget.id,
        payload: {
          status: "Active",
        },
      });
      setUnlockTarget(null);
    } catch {
      // Toast error đã được xử lý tự động trong mutation hook
    }
  };

  // Cấu hình các cột cho DataTable với sort built-in
  const columns = useMemo(
    () =>
      columnHelper.columns([
        // Cột 1: Thông tin người dùng & Avatar (sortable by fullName)
        columnHelper.accessor("fullName", {
          id: "fullName",
          header: ({ column }) => {
            const isSorted = column.getIsSorted();
            return (
              <button
                type="button"
                onClick={() => column.toggleSorting(isSorted === "asc")}
                className="inline-flex cursor-pointer items-center gap-1.5 pl-2 font-semibold text-text-muted transition-colors hover:text-primary"
              >
                <span>Người dùng</span>
                {isSorted === "asc" ? (
                  <ArrowUp className="size-3 text-primary" />
                ) : isSorted === "desc" ? (
                  <ArrowDown className="size-3 text-primary" />
                ) : (
                  <ArrowUpDown className="size-3 text-text-muted/40" />
                )}
              </button>
            );
          },
          cell: ({ row }) => {
            const u = row.original;
            const isCurrent = currentUser?.id === u.id;
            return (
              <div className="flex items-center gap-3 pl-2">
                <UserAvatar
                  name={u.fullName}
                  src={u.avatarUrl || ""}
                  className="h-9 w-9 shrink-0 rounded-md ring-1 ring-border"
                />
                <div className="flex min-w-0 flex-col">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate font-semibold text-text-main">
                      {u.fullName}
                    </span>
                    {isCurrent && (
                      <span className="py-0.2 rounded-full bg-primary/10 px-1.5 text-[10px] font-semibold text-primary">
                        Bạn
                      </span>
                    )}
                  </div>
                  <span className="truncate text-[11px] text-text-muted">
                    {u.email}
                  </span>
                </div>
              </div>
            );
          },
        }),

        // Cột 2: Số điện thoại
        columnHelper.accessor("phone", {
          id: "phone",
          header: "Số điện thoại",
          cell: ({ row }) => {
            const phone = row.original.phone;
            return (
              <span className="text-xs text-text-main">
                {phone || <span className="text-text-muted/50">—</span>}
              </span>
            );
          },
        }),

        // Cột 3: Vai trò
        columnHelper.display({
          id: "roles",
          header: "Vai trò",
          cell: ({ row }) => {
            const roles = row.original.roles;
            return (
              <div className="flex flex-wrap items-center gap-1">
                {roles && roles.length > 0 ? (
                  roles.map((r) => {
                    const badge = ROLE_BADGE_CONFIG[r] ?? {
                      label: r,
                      badgeClass: "bg-bg text-text-muted border-border",
                    };
                    return (
                      <span
                        key={r}
                        className={cn(
                          "inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold tracking-wide",
                          badge.badgeClass,
                        )}
                      >
                        {badge.label}
                      </span>
                    );
                  })
                ) : (
                  <span className="text-text-muted/50">—</span>
                )}
              </div>
            );
          },
        }),

        // Cột 4: Trạng thái (sortable by status)
        columnHelper.accessor("status", {
          id: "status",
          header: ({ column }) => {
            const isSorted = column.getIsSorted();
            return (
              <button
                type="button"
                onClick={() => column.toggleSorting(isSorted === "asc")}
                className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-text-muted transition-colors hover:text-primary"
              >
                <span>Trạng thái</span>
                {isSorted === "asc" ? (
                  <ArrowUp className="size-3 text-primary" />
                ) : isSorted === "desc" ? (
                  <ArrowDown className="size-3 text-primary" />
                ) : (
                  <ArrowUpDown className="size-3 text-text-muted/40" />
                )}
              </button>
            );
          },
          cell: ({ row }) => {
            // Capitalize status key để lấy config
            const lowerStatus = row.original.status?.toLowerCase() || "";
            const statusKey =
              lowerStatus.charAt(0).toUpperCase() + lowerStatus.slice(1);
            const statusConfig =
              STATUS_BADGE_CONFIG[statusKey] ?? STATUS_BADGE_CONFIG.Active;
            const StatusIcon = statusConfig.icon;
            return (
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap",
                  statusConfig.badgeClass,
                )}
              >
                <StatusIcon className="size-3" />
                {statusConfig.label}
              </span>
            );
          },
        }),

        // Cột 5: Ngày tham gia (sortable by createdAt)
        columnHelper.accessor("createdAt", {
          id: "createdAt",
          header: ({ column }) => {
            const isSorted = column.getIsSorted();
            return (
              <button
                type="button"
                onClick={() => column.toggleSorting(isSorted === "asc")}
                className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-text-muted transition-colors hover:text-primary"
              >
                <span>Ngày tham gia</span>
                {isSorted === "asc" ? (
                  <ArrowUp className="size-3 text-primary" />
                ) : isSorted === "desc" ? (
                  <ArrowDown className="size-3 text-primary" />
                ) : (
                  <ArrowUpDown className="size-3 text-text-muted/40" />
                )}
              </button>
            );
          },
          cell: ({ row }) => {
            const createdAt = row.original.createdAt;
            return (
              <div className="flex flex-col text-xs">
                <span className="font-semibold text-text-main">
                  {dayjs(createdAt).format("DD/MM/YYYY")}
                </span>
                <span className="text-[11px] text-text-muted">
                  {dayjs(createdAt).format("HH:mm")}
                </span>
              </div>
            );
          },
        }),

        // Cột 6: Thao tác (Button icon không label)
        columnHelper.display({
          id: "actions",
          header: () => (
            <div className="pr-2 text-right font-semibold">Thao tác</div>
          ),
          meta: { className: "text-right" },
          cell: ({ row }) => {
            const u = row.original;
            const isCurrent = currentUser?.id === u.id;
            const status = u.status?.toLowerCase();
            return (
              <div className="flex items-center justify-end gap-1">
                {isCurrent ? (
                  <Button
                    variant="secondary"
                    icon={Shield}
                    iconSize={14}
                    disabled
                    title="Không thể tự khóa tài khoản của chính bạn"
                    className="size-8! rounded-lg! border-0! bg-transparent! p-0! text-text-muted/30! shadow-none! ring-0!"
                  />
                ) : status === "locked" ? (
                  <Button
                    variant="primary"
                    icon={Unlock}
                    iconSize={14}
                    onClick={() => setUnlockTarget(u)}
                    title="Mở khóa tài khoản"
                    className="size-8! rounded-lg! border-0! bg-transparent! p-0! text-status-success! shadow-none! ring-0! hover:bg-status-success/10!"
                  />
                ) : status === "active" ? (
                  <Button
                    variant="secondary"
                    icon={Lock}
                    iconSize={14}
                    onClick={() => {
                      setLockReasonError(null);
                      setLockReason("");
                      setLockTarget(u);
                    }}
                    title="Khóa tài khoản"
                    className="size-8! rounded-lg! border-0! bg-transparent! p-0! text-status-error! shadow-none! ring-0! hover:bg-status-error/10!"
                  />
                ) : (
                  <span
                    className="text-xs text-text-muted"
                    aria-label="Không có thao tác"
                  >
                    —
                  </span>
                )}
              </div>
            );
          },
        }),
      ]),
    [currentUser?.id],
  );

  return (
    <div className="space-y-6">
      {/* =========================================================================
          1. HEADER KHU VỰC QUẢN TRỊ NGƯỜI DÙNG
         ========================================================================= */}
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-text-main sm:text-2xl">
            Quản trị người dùng
          </h1>
          <p className="text-xs text-text-muted sm:text-sm">
            Kiểm soát tài khoản, phân quyền vai trò và bảo vệ tính an toàn của
            toàn hệ thống
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            icon={RotateCw}
            iconSize={14}
            isLoading={isRefetching}
            onClick={() => refetch()}
            className="h-9! px-3! text-xs! font-medium!"
          >
            Làm mới
          </Button>
        </div>
      </div>

      {/* =========================================================================
          2. BỘ LỌC VAI TRÒ (TABS) & TÌM KIẾM + TRẠNG THÁI (ANIMATE-UI SELECT)
         ========================================================================= */}
      <div className="rounded-2xl border border-border bg-surface p-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          {/* Tabs vai trò */}
          <div className="flex flex-wrap items-center gap-1 border-b border-border/60 pb-2 lg:border-b-0 lg:pb-0">
            {ROLE_TABS.map((tab) => {
              const isActive = activeRoleTab === tab.key;
              const count =
                tab.key === "ALL"
                  ? (overview?.users.total ?? totalItems)
                  : undefined;

              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => handleRoleTabChange(tab.key)}
                  className={cn(
                    "inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all",
                    isActive
                      ? "bg-secondary-light text-primary"
                      : "text-text-muted hover:bg-bg hover:text-text-main",
                  )}
                >
                  <span>{tab.label}</span>
                  {typeof count === "number" && (
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[11px] font-semibold transition-colors",
                        isActive
                          ? "bg-primary text-white"
                          : "bg-bg text-text-muted",
                      )}
                    >
                      {count < 10 && count > 0 ? `0${count}` : count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Cụm công cụ tìm kiếm và lọc trạng thái */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            {/* Lọc trạng thái bằng Animate-UI Select */}
            <div className="w-full sm:w-44">
              <Select.Root
                items={STATUS_OPTIONS}
                value={activeStatus}
                onValueChange={(val) => {
                  if (val) handleStatusChange(val);
                }}
              >
                <Select.Trigger
                  aria-label="Lọc theo trạng thái"
                  className="group flex h-9 w-full cursor-pointer items-center justify-between gap-1.5 rounded-xl border border-border bg-bg px-3 py-1.5 text-xs font-medium text-text-main transition-colors hover:bg-bg-stone focus:border-primary focus:bg-surface focus:ring-1 focus:ring-primary/20 focus:outline-none"
                >
                  <Select.Value />
                  <Select.Icon className="text-text-muted transition-transform duration-200 group-data-popup-open:rotate-180">
                    <ChevronDown className="size-3.5" />
                  </Select.Icon>
                </Select.Trigger>

                <Select.Portal>
                  <Select.Positioner
                    alignItemWithTrigger={false}
                    sideOffset={6}
                  >
                    <Select.Popup className="z-50 min-w-44 overflow-hidden rounded-xl border border-border bg-surface p-1 shadow-md">
                      <Select.List>
                        {STATUS_OPTIONS.map((opt) => (
                          <Select.Item
                            key={opt.value}
                            value={opt.value}
                            className="flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-xs text-text-main transition-colors hover:bg-bg data-highlighted:bg-bg data-[state=checked]:font-semibold data-[state=checked]:text-primary"
                          >
                            <Select.ItemText>{opt.label}</Select.ItemText>
                            <Select.ItemIndicator
                              animation="pop"
                              className="ml-2 text-xs text-primary"
                            >
                              ✓
                            </Select.ItemIndicator>
                          </Select.Item>
                        ))}
                      </Select.List>
                    </Select.Popup>
                  </Select.Positioner>
                </Select.Portal>
              </Select.Root>
            </div>

            {/* Ô tìm kiếm từ khóa */}
            <form
              onSubmit={handleSearchSubmit}
              className="relative w-full sm:w-64"
            >
              <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-muted" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Tên, email, SĐT..."
                className="h-9 w-full rounded-xl border border-border bg-bg py-1.5 pr-8 pl-9 text-xs text-text-main transition-colors outline-none placeholder:text-text-muted/60 focus:border-primary focus:bg-surface focus:ring-1 focus:ring-primary/20"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-text-muted hover:text-text-main"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </form>
          </div>
        </div>
      </div>

      {/* =========================================================================
          3. BẢNG DỮ LIỆU TÀI KHOẢN NGƯỜI DÙNG (DATATABLE VỚI SORTING & PHÂN TRANG)
         ========================================================================= */}
      <div>
        {isLoading ? (
          <div className="rounded-2xl border border-border bg-surface p-4">
            <TableSkeleton />
          </div>
        ) : users.length === 0 ? (
          /* Empty State bằng hình ảnh đồ họa theo yêu cầu */
          <div className="flex flex-col items-center justify-center rounded-2xl border border-border bg-surface p-12 text-center">
            <img
              src={EmptyStreet}
              alt="Không tìm thấy người dùng"
              className="h-44 w-auto object-contain select-none"
            />
            <h3 className="mt-4 text-base font-bold text-text-main">
              Không tìm thấy người dùng nào
            </h3>
            <p className="mt-1 max-w-sm text-xs text-text-muted">
              {search || activeRoleTab !== "ALL" || activeStatus !== "ALL"
                ? "Không có tài khoản nào phù hợp với bộ lọc hiện tại. Hãy thử tìm kiếm với từ khóa khác hoặc xóa bớt tiêu chí lọc."
                : "Hệ thống hiện chưa ghi nhận tài khoản người dùng nào."}
            </p>
            {(search || activeRoleTab !== "ALL" || activeStatus !== "ALL") && (
              <Button
                variant="secondary"
                onClick={handleClearAllFilters}
                className="mt-4 h-8! px-3! text-xs!"
              >
                Xóa bộ lọc
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <DataTable
              columns={columns}
              data={users}
              initialSorting={[{ id: "createdAt", desc: true }]}
              emptyMessage="Không có người dùng nào phù hợp với bộ lọc."
              renderMobileCard={(u) => {
                const isCurrent = currentUser?.id === u.id;
                const statusKey = u.status?.toLowerCase();
                const statusInfo =
                  STATUS_BADGE_CONFIG[u.status] ?? STATUS_BADGE_CONFIG.Active;
                const StatusIcon = statusInfo.icon;

                return (
                  <div className="rounded-2xl border border-border bg-surface p-4">
                    {/* Header: Avatar + Tên + Badge Bạn + Trạng thái */}
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <UserAvatar
                          name={u.fullName}
                          src={u.avatarUrl || ""}
                          className="h-10 w-10 shrink-0 rounded-xl"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="truncate text-sm font-semibold text-text-main">
                              {u.fullName || "Người dùng"}
                            </p>
                            {isCurrent && (
                              <span className="shrink-0 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                                Bạn
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-xs text-text-muted">
                            {u.email}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full border-0 px-2.5 py-0.5 text-[11px] font-semibold ${statusInfo.badgeClass}`}
                      >
                        <StatusIcon className="size-3" />
                        {statusInfo.label}
                      </span>
                    </div>

                    {/* Thông tin đầy đủ: SĐT, Ngày tham gia, Vai trò */}
                    <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
                      <div>
                        <span className="block text-[11px] text-text-muted">
                          Số điện thoại
                        </span>
                        <span className="mt-0.5 block font-semibold text-text-main">
                          {u.phone || "—"}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[11px] text-text-muted">
                          Ngày tham gia
                        </span>
                        <span className="mt-0.5 block font-semibold text-text-main">
                          {dayjs(u.createdAt).format("DD/MM/YYYY HH:mm")}
                        </span>
                      </div>
                      <div className="col-span-2">
                        <span className="mb-1 block text-[11px] text-text-muted">
                          Vai trò
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(u.roles || []).map((roleName) => {
                            const roleCfg = ROLE_BADGE_CONFIG[roleName];
                            return (
                              <span
                                key={roleName}
                                className={`rounded-full border-0 px-2.5 py-0.5 text-[11px] font-medium ${
                                  roleCfg?.badgeClass ??
                                  "bg-bg text-text-muted"
                                }`}
                              >
                                {roleCfg?.label ?? roleName}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Action Bar */}
                    <div className="mt-3.5 flex items-center justify-end gap-2">
                      {isCurrent ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-text-muted">
                          <Shield className="size-3.5" />
                          Tài khoản hiện tại
                        </span>
                      ) : statusKey === "locked" ? (
                        <Button
                          variant="primary"
                          icon={Unlock}
                          iconSize={14}
                          onClick={() => setUnlockTarget(u)}
                          className="h-8! rounded-full! bg-status-success/10! px-3.5! text-xs! font-semibold! text-status-success! shadow-none! hover:bg-status-success/15! hover:shadow-none!"
                        >
                          Mở khóa
                        </Button>
                      ) : statusKey === "active" ? (
                        <Button
                          variant="primary"
                          icon={Lock}
                          iconSize={14}
                          onClick={() => {
                            setLockReasonError(null);
                            setLockReason("");
                            setLockTarget(u);
                          }}
                          className="h-8! rounded-full! bg-status-error/10! px-3.5! text-xs! font-semibold! text-status-error! shadow-none! hover:bg-status-error/15! hover:shadow-none!"
                        >
                          Khóa tài khoản
                        </Button>
                      ) : null}
                    </div>
                  </div>
                );
              }}
            />

            {/* Thanh phân trang Pagination */}
            <DashboardPagination
              currentPage={page}
              totalPages={totalPages}
              totalItems={totalItems}
              pageSize={pageSize}
              onPageChange={(newPage) =>
                updateParams({ page: newPage.toString() })
              }
              entityLabel="người dùng"
            />
          </div>
        )}
      </div>

      {/* =========================================================================
          4. DIALOG XÁC NHẬN KHÓA TÀI KHOẢN (KÈM CẢNH BÁO BẢO MẬT)
         ========================================================================= */}
      <Dialog
        open={Boolean(lockTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setLockTarget(null);
            setLockReason("");
            setLockReasonError(null);
          }
        }}
      >
        <DialogContent className="w-full rounded-2xl border border-border bg-surface p-0 shadow-none sm:max-w-md">
          <div className="p-5 sm:p-6">
            <div className="flex items-start gap-3.5">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-status-error/10 text-status-error ring-1 ring-status-error/20">
                <AlertTriangle className="size-5" />
              </div>
              <div className="space-y-1">
                <DialogTitle className="text-base font-semibold text-text-main">
                  Xác nhận khóa tài khoản
                </DialogTitle>
                <DialogDescription className="text-xs leading-relaxed text-text-muted">
                  Bạn có chắc chắn muốn khóa tài khoản này?
                </DialogDescription>
              </div>
            </div>

            {/* Thông tin đối tượng bị khóa */}
            {lockTarget && (
              <div className="mt-4 rounded-xl border border-border bg-bg/60 p-3.5">
                <div className="flex items-center gap-3">
                  <UserAvatar
                    name={lockTarget.fullName}
                    src={lockTarget.avatarUrl || ""}
                    className="h-10 w-10 shrink-0 ring-1 ring-border"
                  />
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate text-xs font-semibold text-text-main">
                      {lockTarget.fullName}
                    </span>
                    <span className="truncate text-[11px] text-text-muted">
                      {lockTarget.email}
                    </span>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {lockTarget.roles.map((r) => {
                        const badge = ROLE_BADGE_CONFIG[r];
                        return (
                          <span
                            key={r}
                            className={cn(
                              "rounded border px-1.5 py-0.5 text-[9px] font-semibold tracking-wide",
                              badge?.badgeClass ??
                                "border-border bg-bg text-text-muted",
                            )}
                          >
                            {badge?.label ?? r}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Cảnh báo an ninh */}
            <div className="mt-4 rounded-xl border border-status-error/20 bg-status-error/5 p-3 text-xs text-status-error">
              <p className="flex items-center gap-1.5 font-semibold">
                Lưu ý quan trọng:
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-status-error/85">
                Khi khóa tài khoản này, toàn bộ phiên đăng nhập sẽ bị thu hồi
                ngay lập tức và người dùng sẽ bị đăng xuất khỏi toàn bộ thiết
                bị.
              </p>
            </div>

            {/* Nhập lý do khóa (bắt buộc) */}
            <div className="mt-4 space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-text-main">
                  Lý do khóa tài khoản{" "}
                  <span className="text-status-error">*</span>
                </label>
                <span className="text-[11px] text-text-muted">
                  {lockReason.length}/500
                </span>
              </div>
              <textarea
                value={lockReason}
                onChange={(e) => {
                  setLockReason(e.target.value);
                  if (lockReasonError && e.target.value.trim().length >= 5) {
                    setLockReasonError(null);
                  }
                }}
                placeholder="Nhập lý do khóa tài khoản (tối thiểu 5 ký tự)..."
                rows={3}
                maxLength={500}
                className={cn(
                  "w-full resize-none rounded-xl border bg-bg p-2.5 text-xs text-text-main transition-colors outline-none placeholder:text-text-muted/60 focus:bg-surface",
                  lockReasonError
                    ? "border-status-error focus:border-status-error focus:ring-1 focus:ring-status-error/20"
                    : "border-border focus:border-primary focus:ring-1 focus:ring-primary/20",
                )}
              />
              {lockReasonError && (
                <p className="text-[11px] font-medium text-status-error">
                  {lockReasonError}
                </p>
              )}
            </div>
          </div>

          <DialogFooter className="gap-2 border-t border-border/60 bg-bg px-6 py-3 sm:justify-end">
            <Button
              variant="secondary"
              onClick={() => {
                setLockTarget(null);
                setLockReason("");
                setLockReasonError(null);
              }}
              disabled={updateUserStatusMutation.isPending}
              className="h-9! px-4! text-xs!"
            >
              Hủy bỏ
            </Button>
            <Button
              variant="primary"
              onClick={handleConfirmLock}
              disabled={
                updateUserStatusMutation.isPending ||
                lockReason.trim().length < 5
              }
              isLoading={updateUserStatusMutation.isPending}
              className="h-9! bg-status-error! px-4! text-xs! font-semibold! text-white! hover:bg-status-error/90!"
            >
              Khóa tài khoản
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* =========================================================================
          5. DIALOG XÁC NHẬN MỞ KHÓA TÀI KHOẢN
         ========================================================================= */}
      <Dialog
        open={Boolean(unlockTarget)}
        onOpenChange={(open) => {
          if (!open) setUnlockTarget(null);
        }}
      >
        <DialogContent className="w-full rounded-2xl border border-border bg-surface p-0 shadow-none sm:max-w-md">
          <div className="p-5 sm:p-6">
            <div className="flex items-start gap-3.5">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-status-success/10 text-status-success ring-1 ring-status-success/20">
                <ShieldCheck className="size-5" />
              </div>
              <div className="space-y-1">
                <DialogTitle className="text-base font-semibold text-text-main">
                  Mở khóa tài khoản
                </DialogTitle>
                <DialogDescription className="text-xs leading-relaxed text-text-muted">
                  Bạn có chắc chắn muốn mở lại quyền truy cập cho người dùng
                  này?
                </DialogDescription>
              </div>
            </div>

            {/* Thông tin đối tượng mở khóa */}
            {unlockTarget && (
              <div className="mt-4 rounded-xl border border-border bg-bg/60 p-3.5">
                <div className="flex items-center gap-3">
                  <UserAvatar
                    name={unlockTarget.fullName}
                    src={unlockTarget.avatarUrl || ""}
                    className="h-10 w-10 shrink-0 ring-1 ring-border"
                  />
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate text-xs font-semibold text-text-main">
                      {unlockTarget.fullName}
                    </span>
                    <span className="truncate text-[11px] text-text-muted">
                      {unlockTarget.email}
                    </span>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {unlockTarget.roles.map((r) => {
                        const badge = ROLE_BADGE_CONFIG[r];
                        return (
                          <span
                            key={r}
                            className={cn(
                              "rounded border px-1.5 py-0.5 text-[9px] font-semibold tracking-wide",
                              badge?.badgeClass ??
                                "border-border bg-bg text-text-muted",
                            )}
                          >
                            {badge?.label ?? r}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <p className="mt-4 text-xs leading-relaxed text-text-muted">
              Sau khi mở khóa, người dùng sẽ có thể đăng nhập bình thường vào hệ
              thống SmartHire bằng mật khẩu hoặc các phương thức xác thực đã
              đăng ký.
            </p>
          </div>

          <DialogFooter className="gap-2 border-t border-border/60 bg-bg px-6 py-3 sm:justify-end">
            <Button
              variant="secondary"
              onClick={() => setUnlockTarget(null)}
              disabled={updateUserStatusMutation.isPending}
              className="h-9! px-4! text-xs!"
            >
              Hủy bỏ
            </Button>
            <Button
              variant="primary"
              onClick={handleConfirmUnlock}
              isLoading={updateUserStatusMutation.isPending}
              className="h-9! bg-status-success! px-4! text-xs! font-semibold! text-white! hover:bg-status-success/90!"
            >
              Mở khóa tài khoản
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
