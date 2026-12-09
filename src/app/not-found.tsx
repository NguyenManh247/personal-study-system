import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <div className="card-surface p-8">
        <p className="text-4xl font-bold text-primary">404</p>
        <h1 className="mt-2 text-lg font-semibold">Không tìm thấy trang</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Đường dẫn bạn truy cập không tồn tại trong hệ thống ôn thi.
        </p>
        <Link href="/" className="btn-primary mt-5">
          Quay về Dashboard
        </Link>
      </div>
    </div>
  );
}
