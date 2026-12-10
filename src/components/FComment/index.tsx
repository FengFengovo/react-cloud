import { useAppSelector } from "@/store/hooks.ts"
import { getCommentByMusicIDAPI, getRecentlyCommentAPI } from "@/apis/song"
import { useEffect, useRef, useState } from "react"
import CommentItem from "./components/CommentItem"
const FComment = () => {
  const songInfo = useAppSelector((state) => state.playing.songInfo)
  const [hotCommentList, setHotCommentList] = useState([])
  const [recentlyComment, setRecentlyComment] = useState([])
  //cursor 是“下一页”的游标，接口用 cursor 翻页，不再额外传 pageNo（两者语义冲突）
  const [cursor, setCursor] = useState("")
  //是否有更多评论
  const [hasMore, setHasMore] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  //避免快速切歌时旧请求覆盖新歌曲的评论
  const requestIdRef = useRef(0)
  //防止重复点击“更多评论”
  const loadingRef = useRef(false)

  useEffect(() => {
    const reqId = ++requestIdRef.current
    //切歌时先清空评论，避免残留上一首歌的内容
    setHotCommentList([])
    setRecentlyComment([])
    setCursor("")
    setHasMore(true)
    loadingRef.current = false
    setLoadingMore(false)

    const getComment = async () => {
      if (!songInfo?.id) return
      try {
        const [hot, recently] = await Promise.all([
          getCommentByMusicIDAPI(songInfo.id),
          getRecentlyCommentAPI(songInfo.id, 1, ""),
        ])
        //期间切歌了，丢弃结果
        if (reqId !== requestIdRef.current) return
        setHotCommentList(hot?.data?.comments ?? [])
        setRecentlyComment(recently?.data?.comments ?? [])
        setCursor(recently?.data?.cursor ?? "")
        setHasMore(Boolean(recently?.data?.more))
      } catch (e) {
        console.error("获取评论失败:", e)
      }
    }
    getComment()
  }, [songInfo?.id])

  //获取更多评论
  const getMoreComment = async () => {
    if (!songInfo?.id || !cursor || !hasMore) return
    if (loadingRef.current) return
    loadingRef.current = true
    setLoadingMore(true)

    const reqId = requestIdRef.current
    try {
      const res = await getRecentlyCommentAPI(songInfo.id, 2, cursor)
      //期间切歌了，丢弃结果
      if (reqId !== requestIdRef.current) return
      const nextComments = res?.data?.comments ?? []
      //用函数式更新合并，避免闭包读到旧数组
      setRecentlyComment((prev) => {
        //按 commentId 去重，防止重复追加
        const existed = new Set(prev.map((c) => c.commentId))
        return [
          ...prev,
          ...nextComments.filter(
            (c: { commentId: string }) => !existed.has(c.commentId),
          ),
        ]
      })
      setCursor(res?.data?.cursor ?? "")
      setHasMore(Boolean(res?.data?.more))
    } catch (e) {
      console.error("加载更多评论失败:", e)
    } finally {
      loadingRef.current = false
      setLoadingMore(false)
    }
  }
  return (
    <div className="h-full pt-4 text-white ">
      <div className="w-90% m-auto">
        <h2>热门评论</h2>
        <CommentItem CommentList={hotCommentList} />
        <h2 className="mb-5">最新评论</h2>
        <CommentItem CommentList={recentlyComment} />
        <div
          onClick={getMoreComment}
          className="flex justify-center cursor-pointer pb-90px pt-30px"
        >
          {loadingMore ? "加载中..." : hasMore ? "更多评论" : "没有更多了"}
        </div>
      </div>
    </div>
  )
}
export default FComment