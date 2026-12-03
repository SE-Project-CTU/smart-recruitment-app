/**
 * Sinh danh sách số trang hiển thị dạng pagination.
 * - compact = true (mobile): tối đa 5 mục số/dấu "..." để không tràn màn hình nhỏ.
 * - compact = false (desktop): khi totalPages <= 7 hiển thị đủ, > 7 rút gọn bằng "...".
 */
export function getPaginationRange(
  currentPage: number,
  totalPages: number,
  compact = false,
): (number | "...")[] {
  if (totalPages <= 1) return [1];

  if (compact) {
    if (totalPages <= 5) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }

    if (currentPage <= 2) {
      return [1, 2, 3, "...", totalPages];
    }

    if (currentPage >= totalPages - 1) {
      return [1, "...", totalPages - 2, totalPages - 1, totalPages];
    }

    return [1, "...", currentPage, "...", totalPages];
  }

  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  // Đầu danh sách (trang 1..4)
  if (currentPage <= 4) {
    return [1, 2, 3, 4, 5, "...", totalPages];
  }

  // Cuối danh sách (cách trang cuối <= 3)
  if (currentPage >= totalPages - 3) {
    return [
      1,
      "...",
      totalPages - 4,
      totalPages - 3,
      totalPages - 2,
      totalPages - 1,
      totalPages,
    ];
  }

  // Ở giữa
  return [
    1,
    "...",
    currentPage - 1,
    currentPage,
    currentPage + 1,
    "...",
    totalPages,
  ];
}
