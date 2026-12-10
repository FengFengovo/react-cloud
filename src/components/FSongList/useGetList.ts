import {
  getDailySongsAPI,
  getListInfo,
  getPlayListAPI,
} from "@/apis/recommend.ts"
import { useCallback, useEffect, useRef, useState } from "react"
import { getRecentlyPlayedAPI } from "@/apis/song.ts"
import { getMusicByKeyAPI } from "@/apis/search.ts"
import { useLocation, useSearchParams } from "react-router-dom"
import { getAllSongsBySingerIdAPI } from "@/apis/singer"

interface Info {
  coverImgUrl: string
  name: string
  description: string
  creator: {
    avatarUrl: string
    nickname: string
  }
  createTime: number
  trackCount?: number
  tracks?: any[]
  trackIds?: { id: number }[]
}

/** 列表只用到这几个字段，把 playlist/detail 里每首歌上百个冗余字段裁掉
 *  （实测 1000 首从 1226KB 降到 138KB），减少内存占用和 Table 内部遍历开销 */
function slimSongs(list: any[]) {
  if (!Array.isArray(list)) return []
  return list.map((s) => ({
    id: s.id,
    name: s.name,
    ar: s.ar?.map((a: any) => ({ id: a.id, name: a.name })),
    al: { id: s.al?.id, name: s.al?.name },
    dt: s.dt,
  }))
}

//续拉分页大小。
//首屏由 playlist/detail 内嵌的 tracks 提供（1000 首），超出的部分才走这里。
//取 500 是为了让常见的"只超出几百首"的歌单一轮就能拉完
//（track/all 的耗时与 limit 基本无关，一次多拿不会更慢，反而少一个往返）
const PAGE_SIZE = 500

function useGetList() {
  const [searchParams] = useSearchParams()
  //从路由参数中提取出关键字
  const key = searchParams.get("key")
  const id = searchParams.get("id")
  const location = useLocation()
  const [info, setInfo] = useState<Info>()
  const [playList, setPlayList] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  //是否还有更多（仅歌单分页时使用）
  const [hasMore, setHasMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)

  //记录当前歌单的总数与已加载数量
  const totalRef = useRef(0)
  const loadedRef = useRef(0)
  const currentIdRef = useRef<string | null>(null)
  const loadingMoreRef = useRef(false)

  useEffect(() => {
    // 每次路由变化都重置状态，避免残留上一个页面的数据
    setPlayList(null)
    setInfo(undefined)
    setIsLoading(true)
    setHasMore(false)
    setLoadingMore(false)
    totalRef.current = 0
    loadedRef.current = 0
    currentIdRef.current = id
    loadingMoreRef.current = false

    // 用 cancelled 标记丢弃组件卸载/路由切换后才返回的响应
    let cancelled = false

    //获取每日推荐列表
    const getDailyList = async () => {
      try {
        const res = await getDailySongsAPI()
        if (cancelled) return
        setPlayList(res?.data?.dailySongs)
      } catch (e) {
        console.log(e)
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    /**
     * 根据 id 加载歌单
     *
     * 优化依据（对 1277 首歌单实测）：
     *  - playlist/detail        冷启动 1.2~1.3s，返回 2.3MB，内含 tracks（前 1000 首完整曲目）+ trackIds（1277 个 id）
     *  - playlist/track/all     冷启动 1.5~1.6s。它内部其实是「先请求 v6/playlist/detail 拿 trackIds，
     *                           再请求 v3/song/detail 批量查歌曲」，也就是把 detail 的活干了两遍
     *  - 且 track/all 的耗时几乎与 limit 无关（limit=30 也要 1.5s），说明瓶颈是固定的服务端往返，不是传输体积
     *
     * 结论：首屏只需要一次 playlist/detail，直接用它内嵌的 tracks 渲染，
     * 省掉第二次请求，首屏从 ~1.6s 降到 ~1.3s；同时头部信息也一起来了，不需要再单独占位。
     */
    const getListByID = async () => {
      try {
        const detail = await getListInfo(id)
        if (cancelled) return

        const playlist = detail?.playlist
        const tracks = slimSongs(playlist?.tracks ?? [])

        setInfo(playlist)
        setPlayList(tracks)

        //内嵌 tracks 最多 1000 首，用它作为"已加载"起点
        loadedRef.current = tracks.length
        totalRef.current = playlist?.trackCount ?? tracks.length
        setHasMore(
          tracks.length > 0 && loadedRef.current < totalRef.current,
        )
      } catch (e) {
        console.error("歌单加载失败:", e)
        if (!cancelled) setPlayList([])
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    //获取最近播放列表
    const getRecentlyList = async () => {
      try {
        const res = await getRecentlyPlayedAPI()
        if (cancelled) return
        const recentlyList = res.data.list.map((item) => {
          return item.data
        })
        setPlayList(recentlyList)
      } catch (e) {
        console.log(e)
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    //根据关键词搜索音乐
    const getMusicByKey = async (key: string) => {
      try {
        const res = await getMusicByKeyAPI(key)
        if (cancelled) return
        const formattedSongs = res.result.songs.map((song) => ({
          id: song.id,
          name: song.name,
          ar: song.artists.map((artist) => ({
            id: artist.id,
            name: artist.name,
          })),
          al: {
            id: song.album.id,
            name: song.album.name,
          },
          dt: song.duration,
        }))
        setPlayList(formattedSongs)
      } catch (e) {
        console.error("搜索失败:", e)
        if (!cancelled) setPlayList([])
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    //获取歌手所有音乐
    const getAllSongsBySingerId = async () => {
      //刷新歌手页时路由 state 会丢失，这里做兜底避免直接抛错
      const singerId = (location.state as { id?: number } | null)?.id
      if (!singerId) {
        setIsLoading(false)
        console.warn("缺少歌手 id（页面被刷新），无法加载歌曲列表")
        return
      }
      try {
        const res = await getAllSongsBySingerIdAPI(singerId)
        if (cancelled) return
        setPlayList(res.songs)
      } catch (e) {
        console.log(e)
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    if (location.pathname === "/search" && key) {
      getMusicByKey(key)
    } else if (location.pathname === "/recently") {
      getRecentlyList()
    } else if (location.pathname === "/dailySongs") {
      getDailyList()
    } else if (location.pathname === "/singerhome") {
      getAllSongsBySingerId()
    } else if (id) {
      getListByID()
    } else {
      setIsLoading(false)
    }

    return () => {
      cancelled = true
    }
    // location 必须进依赖：pathname / state 变化都要重新取数
  }, [id, key, location.pathname, location.state])

  /**
   * 加载歌单的下一页（滚动到底部时调用）
   * 首屏用的是 playlist/detail 内嵌的 tracks（最多 1000 首），
   * 只有歌单超过 1000 首时才会走到这里，从 offset=已加载数 续拉。
   * 使用 ref 判断状态，避免闭包旧值与重复请求
   */
  const loadMore = useCallback(async () => {
    const listId = currentIdRef.current
    if (!listId) return
    if (loadingMoreRef.current) return
    if (loadedRef.current >= totalRef.current) return

    loadingMoreRef.current = true
    setLoadingMore(true)

    const offset = loadedRef.current
    try {
      const res = await getPlayListAPI(listId, offset, PAGE_SIZE)
      //期间切换了歌单，丢弃结果
      if (currentIdRef.current !== listId) return
      const songs = slimSongs(res.songs ?? [])
      if (!songs.length) {
        //接口返回空说明已到底
        totalRef.current = loadedRef.current
        setHasMore(false)
        return
      }
      setPlayList((prev: any[]) => {
        //按 id 去重，避免接口分页重叠导致重复行
        const existed = new Set((prev ?? []).map((s) => s.id))
        return [...(prev ?? []), ...songs.filter((s) => !existed.has(s.id))]
      })
      loadedRef.current = offset + songs.length
      setHasMore(loadedRef.current < totalRef.current && songs.length > 0)
    } catch (e) {
      console.error("加载更多歌曲失败:", e)
    } finally {
      loadingMoreRef.current = false
      setLoadingMore(false)
    }
  }, [])

  return {
    playList,
    info,
    isLoading,
    hasMore,
    loadingMore,
    loadMore,
  }
}

export default useGetList