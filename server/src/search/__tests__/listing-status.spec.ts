import { describe, expect, it, vi } from 'vitest';
import {
  checkSingleListingStatus,
  isSafePublicHttpUrl,
} from '../listing-status';

describe('listing-status（Step 6 輕量刊登狀態查核與 SSRF 防護）', () => {
  it('區分五種刊登狀態，絕不將被阻擋或搜尋可見等同於仍在售', async () => {
    // 1. active_confirmed
    const activeRes = await checkSingleListingStatus(
      'https://buy.yungching.com.tw/house/1001',
      {
        fetchFn: vi.fn<typeof fetch>().mockResolvedValue(
          new Response('<html><body>總價 1480 萬 格局 3房2廳 屋齡 18年 預約看屋</body></html>', {
            status: 200,
          }),
        ),
      },
    );
    expect(activeRes.status).toBe('active_confirmed');

    // 2. search_visible_unverified（網站回傳 403 阻擋）
    const blockedRes = await checkSingleListingStatus(
      'https://sale.591.com.tw/home/house/detail/2/1002.html',
      {
        fetchFn: vi.fn<typeof fetch>().mockResolvedValue(
          new Response('Forbidden', { status: 403 }),
        ),
      },
    );
    expect(blockedRes.status).toBe('search_visible_unverified');
    expect(blockedRes.httpStatusCode).toBe(403);

    // 3. link_broken（HTTP 404）
    const brokenRes = await checkSingleListingStatus(
      'https://www.rakuya.com.tw/sell_item/info?ehid=404',
      {
        fetchFn: vi.fn<typeof fetch>().mockResolvedValue(
          new Response('Not Found', { status: 404 }),
        ),
      },
    );
    expect(brokenRes.status).toBe('link_broken');

    // 4. delisted（頁內出現已下架字樣）
    const delistedRes = await checkSingleListingStatus(
      'https://buy.housefun.com.tw/buy/house/9999',
      {
        fetchFn: vi.fn<typeof fetch>().mockResolvedValue(
          new Response('<html><body>很抱歉，此物件已下架或已售出</body></html>', {
            status: 200,
          }),
        ),
      },
    );
    expect(delistedRes.status).toBe('delisted');

    // 5. unknown（逾時或網路失敗）
    const abortErr = new Error('aborted');
    abortErr.name = 'AbortError';
    const timeoutRes = await checkSingleListingStatus(
      'https://www.sinyi.com.tw/buy/house/12345',
      {
        fetchFn: vi.fn<typeof fetch>().mockRejectedValue(abortErr),
      },
    );
    expect(timeoutRes.status).toBe('unknown');
  });

  it('封鎖內網與非公開協議網址（SSRF 防護）', async () => {
    expect(isSafePublicHttpUrl('http://127.0.0.1:5173/admin')).toBe(false);
    expect(isSafePublicHttpUrl('http://localhost:3000/secret')).toBe(false);
    expect(isSafePublicHttpUrl('http://169.254.169.254/latest/meta-data')).toBe(false);
    expect(isSafePublicHttpUrl('http://192.168.1.10/')).toBe(false);
    expect(isSafePublicHttpUrl('file:///etc/passwd')).toBe(false);
    expect(isSafePublicHttpUrl('https://sale.591.com.tw/home/house/detail/2/1.html')).toBe(true);

    const mockFetch = vi.fn<typeof fetch>();
    const res = await checkSingleListingStatus('http://127.0.0.1:8080/internal', {
      fetchFn: mockFetch,
    });
    expect(res.status).toBe('unknown');
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
