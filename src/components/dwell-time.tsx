"use client";

import { track } from "@vercel/analytics";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { DWELL_EVENT, createDwellTimer } from "@/lib/dwell.mjs";

// 페이지에 머문 시간을 방문 통계에 커스텀 이벤트 하나로 보낸다 (ADR-0012 "머문 시간 추가").
// 경로가 바뀔 때마다 새 조회로 잰다. 쿼리나 해시만 바뀌면 같은 조회다(Vercel의 페이지 조회와 같음).
// 탭이 보이는 동안만 센다. 새 탭으로 열어 두고 보지 않은 시간이 읽은 시간으로 잡히지 않게 하려는 것이다.
// 사이트 안 이동, 탭 숨김(visibilitychange), pagehide 중 처음 오는 때에 한 번만 보낸다.
// 휴대폰에서는 다른 앱으로 간 뒤 브라우저가 탭을 정리하면 pagehide가 오지 않아서, 숨길 때 보낸다.
// 돌아와 더 읽어도 다시 보내지 않는다. 한 조회가 이벤트 여러 개로 잡히면 조회 수와 견줄 수 없다.
// 본인 방문 빼기(?stats=off)는 PageViews의 beforeSend가 track 이벤트도 거르므로 여기서 따로 보지 않는다.
export function DwellTime() {
  const pathname = usePathname();

  useEffect(() => {
    const timer = createDwellTimer(location.pathname, performance.now(), document.visibilityState === "visible");
    const send = () => {
      const data = timer.end(performance.now());
      if (data) track(DWELL_EVENT, data);
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") timer.show(performance.now());
      else send();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", send);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", send);
      // 사이트 안에서 다른 페이지로 옮기면 경로가 바뀌어 여기서 앞 조회를 보낸다.
      send();
    };
  }, [pathname]);

  return null;
}
