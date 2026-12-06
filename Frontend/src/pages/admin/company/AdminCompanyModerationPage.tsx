import { useState, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { createColumnHelper } from "@tanstack/react-table";
import {
  Check,
  X,
  Eye,
  Search,
  RotateCw,
  Clock,
  CheckCircle2,
  XCircle,
  ShieldCheck,
} from "lucide-react";
import dayjs from "dayjs";
import "dayjs/locale/vi";

import {
  Button,
  DashboardPagination,
  DataTable,
  type DataTableFeatures,
  TableSkeleton,
} from "@/components/common";
import {
  Tooltip,
  TooltipPanel,
  TooltipTrigger,
} from "@/components/animate-ui/components/base/tooltip";
import { CompanyLogo } from "@/components/company/CompanyLogo";
import { UserAvatar } from "@/components/common/UserAvatar";
import { EmptyStreet, EmptyState } from "@/assets/images/decoration";
import { CompanyInspectionSheet } from "./CompanyInspectionSheet";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  useAdminCompanies,
  useAdminDashboardOverview,
  useVerifyCompany,
} from "@/hooks/queries/useAdmin";
import type {
  AdminCompanyItem,
  AdminCompanyVerificationStatus,
} from "@/types/admin";
import { cn } from "@/lib/utils";

dayjs.locale("vi");

type TabKey = "Pending" | "Verified" | "Rejected" | "All";

interface TabConfig {
  key: TabKey;
  label: string;
}

const TABS: TabConfig[] = [
  { key: "Pending", label: "Chờ thẩm định" },
  { key: "Verified", label: "Đã xác thực" },
  { key: "Rejected", label: "Đã từ chối" },
  { key: "All", label: "Tất cả hồ sơ" },
];

const columnHelper = createColumnHelper<DataTableFeatures, AdminCompanyItem>();

export default function AdminCompanyModerationPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  // Đọc params từ URL
  const activeTab = (searchParams.get("tab") || "Pending") as TabKey;
  const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
  const search = searchParams.get("search") || "";
  const pageSize = 10;

  // Local state cho search input
  const [searchInput, setSearchInput] = useState(search);

  // Sheet xem hồ sơ chi tiết
  const [inspectingCompany, setInspectingCompany] =
    useState<AdminCompanyItem | null>(null);
  const [isSheetOpen, setIsSheetOpen] = useState(false);

  // Dialog xác nhận duyệt nhanh từ table row
  const [approveTarget, setApproveTarget] = useState<AdminCompanyItem | null>(
    null,
  );

  // Dialog từ chối kèm lý do từ table row
  const [rejectTarget, setRejectTarget] = useState<AdminCompanyItem | null>(
    null,
  );
  const [rejectionReason, setRejectionReason] = useState("");
  const [reasonError, setReasonError] = useState("");

  const verifyMutation = useVerifyCompany();

  // Lấy tổng quan số lượng cho Tab badge
  const { data: overview } = useAdminDashboardOverview();
  const counts = useMemo(() => {
    return {
      Pending: overview?.companies.pendingVerification ?? 0,
      Verified: overview?.companies.verified ?? 0,
      Rejected: overview?.companies.rejected ?? 0,
      All: overview?.companies.total ?? 0,
    };
  }, [overview]);

  // Xác định verificationStatus để gọi API
  const queryStatus =
    activeTab === "All"
      ? undefined
      : (activeTab as AdminCompanyVerificationStatus);

  // Query danh sách doanh nghiệp
  const {
    data: pagedResponse,
    isLoading,
    isRefetching,
    refetch,
  } = useAdminCompanies({
    verificationStatus: queryStatus,
    search: search || undefined,
    page,
    pageSize,
  });

  const companies = pagedResponse?.data ?? [];
  const meta = pagedResponse?.meta;
  const totalItems = meta?.totalItems ?? 0;
  const totalPages = meta?.totalPages ?? 1;

  // Cập nhật URL search params an toàn
  const updateParams = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([key, val]) => {
      if (val === null || val === "") {
        next.delete(key);
      } else {
        next.set(key, val);
      }
    });
    setSearchParams(next);
  };

  const handleTabChange = (tabKey: TabKey) => {
    updateParams({ tab: tabKey, page: "1" });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateParams({ search: searchInput.trim(), page: "1" });
  };

  const handleClearSearch = () => {
    setSearchInput("");
    updateParams({ search: null, page: "1" });
  };

  const handlePageChange = (newPage: number) => {
    if (newPage < 1 || newPage > totalPages) return;
    updateParams({ page: newPage.toString() });
  };

  // Mở Sheet thẩm định
  const handleInspect = (company: AdminCompanyItem) => {
    setInspectingCompany(company);
    setIsSheetOpen(true);
  };

  // Xử lý xác nhận duyệt
  const handleConfirmApprove = async () => {
    if (!approveTarget) return;
    try {
      await verifyMutation.mutateAsync({
        id: approveTarget.id,
        payload: { verificationStatus: "Verified" },
      });
      setApproveTarget(null);
      refetch();
    } catch {
      // Toast handled by mutation hook
    }
  };

  // Xử lý xác nhận từ chối
  const handleConfirmReject = async () => {
    if (!rejectTarget) return;
    const reason = rejectionReason.trim();
    if (!reason) {
      setReasonError("Vui lòng nhập lý do từ chối hồ sơ doanh nghiệp.");
      return;
    }
    if (reason.length < 5) {
      setReasonError(
        `Lý do từ chối cần tối thiểu 5 ký tự (hiện có ${reason.length}/5 ký tự).`,
      );
      return;
    }
    if (reason.length > 1000) {
      setReasonError(
        `Lý do từ chối không được vượt quá 1,000 ký tự (hiện có ${reason.length} ký tự).`,
      );
      return;
    }

    try {
      await verifyMutation.mutateAsync({
        id: rejectTarget.id,
        payload: {
          verificationStatus: "Rejected",
          reason,
        },
      });
      setRejectTarget(null);
      setRejectionReason("");
      setReasonError("");
      refetch();
    } catch {
      // Toast handled by mutation hook
    }
  };

  // Cấu hình các cột cho DataTable
  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.display({
          id: "index",
          header: () => <div className="text-center font-semibold">#STT</div>,
          meta: { className: "w-16 text-center" },
          cell: ({ row }) => {
            const displayIndex = (page - 1) * pageSize + row.index + 1;
            return (
              <span className="font-semibold text-text-muted">
                #{displayIndex < 10 ? `0${displayIndex}` : displayIndex}
              </span>
            );
          },
        }),

        columnHelper.accessor("name", {
          id: "company",
          header: "Doanh nghiệp",
          meta: { className: "min-w-[180px] max-w-[280px]" },
          cell: ({ row }) => {
            const company = row.original;
            return (
              <div className="flex items-center gap-3">
                <CompanyLogo
                  name={company.name}
                  logoUrl={company.logoUrl}
                  size="sm"
                />
                <div className="min-w-0 flex-1">
                  {/* Desktop: Truncate + Tooltip */}
                  <div className="hidden md:block">
                    <Tooltip>
                      <TooltipTrigger
                        render={
                          <button
                            type="button"
                            onClick={() => handleInspect(company)}
                            className="block max-w-47.5 cursor-pointer truncate text-left font-semibold text-slate-800 transition-colors hover:text-primary lg:max-w-60"
                          >
                            {company.name}
                          </button>
                        }
                      />
                      <TooltipPanel className="max-w-xs wrap-break-word">
                        {company.name}
                      </TooltipPanel>
                    </Tooltip>
                  </div>

                  {/* Mobile: Wrap text */}
                  <div className="block md:hidden">
                    <button
                      type="button"
                      onClick={() => handleInspect(company)}
                      className="block cursor-pointer text-left text-xs leading-snug font-semibold wrap-break-word whitespace-normal text-slate-800 transition-colors hover:text-primary"
                    >
                      {company.name}
                    </button>
                  </div>

                  <span className="block truncate text-xs text-slate-400">
                    {company.email || company.address || "Chưa có email"}
                  </span>
                </div>
              </div>
            );
          },
        }),

        columnHelper.accessor("taxCode", {
          id: "taxCode",
          header: "Mã số thuế",
          meta: { className: "whitespace-nowrap" },
          cell: ({ row }) => (
            <span className="text-slate-700">
              {row.original.taxCode || "—"}
            </span>
          ),
        }),

        columnHelper.accessor((row) => row.owner?.fullName ?? "", {
          id: "owner",
          header: "Chủ sở hữu / Người gửi",
          meta: { className: "min-w-[140px] max-w-[200px]" },
          cell: ({ row }) => {
            const owner = row.original.owner;
            return owner ? (
              <div className="flex max-w-52 min-w-0 items-center gap-2.5">
                <UserAvatar
                  src={owner.avatarUrl || ""}
                  name={owner.fullName}
                  className="size-7 shrink-0 rounded-full border border-border/60"
                />
                <div className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-slate-800">
                    {owner.fullName}
                  </span>
                  <span className="block truncate text-xs text-slate-400">
                    {owner.email}
                  </span>
                </div>
              </div>
            ) : (
              <span className="text-slate-400 italic">—</span>
            );
          },
        }),

        columnHelper.accessor("createdAt", {
          id: "createdAt",
          header: "Thời gian gửi",
          meta: { className: "whitespace-nowrap" },
          cell: ({ row }) => {
            const createdAt = row.original.createdAt;
            return (
              <div className="flex flex-col text-xs">
                <span className="font-semibold text-slate-700">
                  {dayjs(createdAt).format("DD/MM/YYYY")}
                </span>
                <span className="text-[11px] text-slate-400">
                  {dayjs(createdAt).format("HH:mm")}
                </span>
              </div>
            );
          },
        }),

        columnHelper.accessor("verificationStatus", {
          id: "verificationStatus",
          header: "Trạng thái",
          meta: { className: "whitespace-nowrap" },
          cell: ({ row }) => {
            const status = (
              row.original.verificationStatus || "Pending"
            ).toUpperCase();
            if (status === "PENDING") {
              return (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-amber-700">
                  <Clock className="size-3" />
                  Chờ thẩm định
                </span>
              );
            }
            if (status === "VERIFIED") {
              return (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-emerald-700">
                  <CheckCircle2 className="size-3" />
                  Đã xác thực
                </span>
              );
            }
            if (status === "REJECTED") {
              return (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold whitespace-nowrap text-rose-700">
                  <XCircle className="size-3" />
                  Đã từ chối
                </span>
              );
            }
            return null;
          },
        }),

        columnHelper.display({
          id: "actions",
          header: () => (
            <div className="text-right font-semibold">Thao tác</div>
          ),
          meta: { className: "text-right whitespace-nowrap" },
          cell: ({ row }) => {
            const company = row.original;
            const status = (
              company.verificationStatus || "Pending"
            ).toUpperCase();
            const isPending = status === "PENDING";

            return (
              <div className="flex items-center justify-end gap-1.5">
                {/* Nút Xem chi tiết hồ sơ */}
                <Button
                  variant="secondary"
                  icon={Eye}
                  iconSize={15}
                  title="Xem hồ sơ chi tiết"
                  onClick={() => handleInspect(company)}
                  className="size-8! rounded-lg! border-0! bg-transparent! p-0! text-primary! shadow-none! ring-0! hover:bg-secondary-light/50! hover:text-primary-dark!"
                />

                {/* Nút Phê duyệt nhanh */}
                {isPending && (
                  <Button
                    variant="primary"
                    icon={Check}
                    iconSize={15}
                    title="Phê duyệt doanh nghiệp"
                    onClick={() => setApproveTarget(company)}
                    className="size-8! rounded-lg! border-0! bg-transparent! p-0! text-emerald-600! shadow-none! ring-0! hover:bg-emerald-50! hover:text-emerald-700!"
                  />
                )}

                {/* Nút Từ chối */}
                {isPending && (
                  <Button
                    variant="secondary"
                    icon={X}
                    iconSize={15}
                    title="Từ chối hồ sơ"
                    onClick={() => {
                      setRejectTarget(company);
                      setRejectionReason("");
                      setReasonError("");
                    }}
                    className="size-8! rounded-lg! border-0! bg-transparent! p-0! text-rose-500! shadow-none! ring-0! hover:bg-rose-50! hover:text-rose-600!"
                  />
                )}
              </div>
            );
          },
        }),
      ]),
    [page, pageSize],
  );

  return (
    <div className="space-y-6 pb-12 font-sans">
      {/* 1. Tiêu đề trang & Thông tin */}
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-text-main sm:text-xl">
            Kiểm duyệt doanh nghiệp
          </h2>
          <p className="text-xs text-text-muted sm:text-sm">
            Kiểm tra mã số thuế, giấy phép kinh doanh và cấp quyền tuyển dụng
            công khai cho doanh nghiệp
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

      {/* 2. Bộ lọc trạng thái & Tìm kiếm */}
      <div className="rounded-2xl border border-border bg-white p-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          {/* Tabs trạng thái */}
          <div className="no-scrollbar flex items-center gap-1 overflow-x-auto border-b border-border pb-2 lg:border-b-0 lg:pb-0">
            {TABS.map((tab) => {
              const isActive = activeTab === tab.key;
              const count = counts[tab.key] ?? 0;

              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => handleTabChange(tab.key)}
                  className={cn(
                    "inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-all",
                    isActive
                      ? "bg-secondary-light text-primary"
                      : "text-text-muted hover:bg-bg hover:text-text-main",
                  )}
                >
                  <span>{tab.label}</span>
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
                </button>
              );
            })}
          </div>

          {/* Ô tìm kiếm */}
          <form
            onSubmit={handleSearchSubmit}
            className="relative w-full sm:w-80"
          >
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm theo tên hoặc MST doanh nghiệp..."
              className="w-full rounded-xl border border-border bg-slate-50/50 py-2 pr-8 pl-9 text-xs text-slate-800 transition-colors outline-none focus:border-primary focus:bg-white focus:ring-1 focus:ring-primary/20"
            />
            {searchInput && (
              <button
                type="button"
                onClick={handleClearSearch}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="size-3.5" />
              </button>
            )}
          </form>
        </div>

        {/* 3. Bảng dữ liệu Doanh nghiệp hoặc Empty State dạng ảnh */}
        <div className="mt-4">
          {isLoading ? (
            <TableSkeleton />
          ) : companies.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <img
                src={search ? EmptyState : EmptyStreet}
                alt="Không có dữ liệu"
                loading="lazy"
                className="h-64 w-auto sm:h-80"
              />
              <h3 className="mt-4 text-base font-bold text-text-main">
                {search
                  ? "Không tìm thấy doanh nghiệp phù hợp"
                  : "Chưa có hồ sơ doanh nghiệp nào"}
              </h3>
              <p className="mt-1 max-w-sm text-xs text-text-muted">
                {search
                  ? `Không có hồ sơ nào khớp với từ khóa "${search}". Vui lòng thử từ khóa khác.`
                  : activeTab === "Pending"
                    ? "Tất cả hồ sơ pháp lý doanh nghiệp đã được xử lý xong!"
                    : "Hiện tại danh mục này chưa có dữ liệu ghi nhận."}
              </p>
              {search && (
                <Button
                  variant="secondary"
                  onClick={handleClearSearch}
                  className="mt-4 h-9! px-4! text-xs! font-semibold!"
                >
                  Xóa tìm kiếm
                </Button>
              )}
            </div>
          ) : (
            <DataTable
              columns={columns}
              data={companies}
              emptyMessage="Không có doanh nghiệp nào phù hợp với bộ lọc."
              renderMobileCard={(company) => {
                const status = (
                  company.verificationStatus || "Pending"
                ).toUpperCase();
                const isPending = status === "PENDING";

                return (
                  <div className="rounded-2xl border border-border bg-surface p-4">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <CompanyLogo
                          name={company.name}
                          logoUrl={company.logoUrl}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-text-main">
                            {company.name}
                          </p>
                          <p className="mt-0.5 text-xs text-text-muted">
                            MST: {company.taxCode || "Chưa cập nhật"}
                          </p>
                        </div>
                      </div>
                      {status === "PENDING" && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-status-warning/10 px-2.5 py-0.5 text-[11px] font-semibold text-status-warning">
                          <Clock className="size-3" />
                          Chờ thẩm định
                        </span>
                      )}
                      {status === "VERIFIED" && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-status-success/10 px-2.5 py-0.5 text-[11px] font-semibold text-status-success">
                          <CheckCircle2 className="size-3" />
                          Đã xác thực
                        </span>
                      )}
                      {status === "REJECTED" && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-status-error/10 px-2.5 py-0.5 text-[11px] font-semibold text-status-error">
                          <XCircle className="size-3" />
                          Đã từ chối
                        </span>
                      )}
                    </div>

                    <p className="mt-2.5 text-xs text-text-muted">
                      Gửi ngày:{" "}
                      {dayjs(company.createdAt).format("DD/MM/YYYY HH:mm")}
                    </p>

                    <div className="mt-3.5 flex flex-wrap items-center justify-end gap-2">
                      <Button
                        variant="secondary"
                        icon={Eye}
                        iconSize={14}
                        onClick={() => handleInspect(company)}
                        className="h-8! rounded-full! bg-bg! px-3! text-xs! font-semibold! text-text-main! ring-0! hover:bg-bg-stone! hover:text-text-main! hover:ring-0!"
                      >
                        Chi tiết
                      </Button>
                      {isPending && (
                        <>
                          <Button
                            variant="secondary"
                            icon={X}
                            iconSize={14}
                            onClick={() => {
                              setRejectTarget(company);
                              setRejectionReason("");
                              setReasonError("");
                            }}
                            className="h-8! rounded-full! bg-status-error/10! px-3! text-xs! font-semibold! text-status-error! ring-0! hover:bg-status-error/15! hover:text-status-error! hover:ring-0!"
                          >
                            Từ chối
                          </Button>
                          <Button
                            variant="primary"
                            icon={Check}
                            iconSize={14}
                            onClick={() => setApproveTarget(company)}
                            className="h-8! rounded-full! px-3.5! text-xs! font-semibold! shadow-none! hover:shadow-none!"
                          >
                            Phê duyệt
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                );
              }}
            />
          )}
        </div>

        {/* 4. Thanh phân trang đồng bộ */}
        <DashboardPagination
          currentPage={page}
          totalPages={totalPages}
          totalItems={totalItems}
          pageSize={pageSize}
          onPageChange={handlePageChange}
          entityLabel="doanh nghiệp"
        />
      </div>

      {/* Sheet thẩm định chi tiết doanh nghiệp */}
      <CompanyInspectionSheet
        company={inspectingCompany}
        isOpen={isSheetOpen}
        onClose={() => {
          setIsSheetOpen(false);
          setInspectingCompany(null);
        }}
        onSuccess={() => refetch()}
      />

      {/* Modal xác nhận Duyệt nhanh doanh nghiệp */}
      <Dialog
        open={Boolean(approveTarget)}
        onOpenChange={(open) => !open && setApproveTarget(null)}
      >
        <DialogContent className="w-full sm:max-w-md p-5 sm:p-6">
          <DialogHeader>
            <div className="mb-2 flex size-12 items-center justify-center rounded-2xl bg-status-success/10 text-status-success">
              <ShieldCheck className="size-6" />
            </div>
            <DialogTitle className="text-lg font-bold text-text-main">
              Xác nhận phê duyệt doanh nghiệp
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed text-text-muted">
              Bạn đang phê duyệt hồ sơ pháp lý của doanh nghiệp{" "}
              <strong className="text-text-main">{approveTarget?.name}</strong>{" "}
              (MST: {approveTarget?.taxCode}). Sau khi duyệt, doanh nghiệp sẽ
              được cấp tích xanh xác thực và quyền xuất bản tin tuyển dụng.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="mt-4 gap-2 sm:justify-end">
            <Button
              variant="secondary"
              onClick={() => setApproveTarget(null)}
              disabled={verifyMutation.isPending}
              className="h-9! px-4! text-xs! font-medium!"
            >
              Hủy
            </Button>
            <Button
              variant="primary"
              icon={Check}
              iconSize={14}
              isLoading={verifyMutation.isPending}
              onClick={handleConfirmApprove}
              className="h-9! bg-status-success! px-4! text-xs! font-semibold! text-white! hover:bg-status-success/90!"
            >
              Xác nhận duyệt
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal nhập lý do Từ chối doanh nghiệp */}
      <Dialog
        open={Boolean(rejectTarget)}
        onOpenChange={(open) => !open && setRejectTarget(null)}
      >
        <DialogContent className="w-full sm:max-w-md p-5 sm:p-6">
          <DialogHeader>
            <div className="mb-2 flex size-12 items-center justify-center rounded-2xl bg-status-error/10 text-status-error">
              <XCircle className="size-6" />
            </div>
            <DialogTitle className="text-lg font-bold text-text-main">
              Từ chối hồ sơ pháp lý doanh nghiệp
            </DialogTitle>
            <DialogDescription className="text-xs leading-relaxed text-text-muted">
              Vui lòng nêu rõ lý do từ chối hồ sơ của{" "}
              <strong className="text-text-main">{rejectTarget?.name}</strong>.
              Lý do này sẽ được thông báo trực tiếp đến chủ sở hữu doanh nghiệp.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-3 space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="company-rejection-reason"
                className="text-xs font-semibold text-text-main"
              >
                Lý do từ chối <span className="text-status-error">*</span>
              </label>
              <span className="text-[11px] text-text-muted">
                {rejectionReason.length}/1000
              </span>
            </div>
            <textarea
              id="company-rejection-reason"
              rows={4}
              maxLength={1000}
              value={rejectionReason}
              onChange={(e) => {
                setRejectionReason(e.target.value);
                if (reasonError) setReasonError("");
              }}
              placeholder="Ví dụ: Giấy phép ĐKKD mờ không đọc được thông tin, hoặc mã số thuế không khớp..."
              className={cn(
                "w-full rounded-xl border border-border bg-bg p-3 text-xs leading-relaxed text-text-main placeholder:text-text-muted focus:border-primary focus:bg-surface focus:ring-1 focus:ring-primary/20 focus:outline-none",
                reasonError && "border-status-error focus:border-status-error",
              )}
            />
            {reasonError && (
              <p className="text-[11px] font-medium text-status-error">
                {reasonError}
              </p>
            )}
          </div>

          <DialogFooter className="mt-4 gap-2 sm:justify-end">
            <Button
              variant="secondary"
              onClick={() => setRejectTarget(null)}
              disabled={verifyMutation.isPending}
              className="h-9! px-4! text-xs! font-medium!"
            >
              Hủy
            </Button>
            <Button
              variant="primary"
              icon={X}
              iconSize={14}
              isLoading={verifyMutation.isPending}
              onClick={handleConfirmReject}
              className="h-9! bg-status-error! px-4! text-xs! font-semibold! text-white! hover:bg-status-error/90!"
            >
              Xác nhận từ chối
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
