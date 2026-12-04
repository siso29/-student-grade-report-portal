import { NextRequest, NextResponse } from "next/server";

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  if (pathname.startsWith("/student")) {
    if (!request.cookies.has("student_session")) {
      return NextResponse.redirect(new URL("/login/student", request.url));
    }
  }

  if (pathname.startsWith("/staff")) {
    if (!request.cookies.has("staff_session")) {
      return NextResponse.redirect(new URL("/login/staff", request.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/student/:path*", "/staff/:path*"],
};
