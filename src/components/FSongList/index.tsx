import "./index.scss"
import { Spin, Table } from "antd"
import { debounce } from "lodash"
import { likeSongAPI } from "@/apis/song.ts"
import { useEffect, useMemo, useRef, useState } from "react"
import React from "react"
import { useAppSelector, useAppDispatch } from "@/store/hooks"
import usePlayingMusic from "@/hooks/usePlayingMusic.ts"
import { setPlayList } from "@/store/modules/playingStore.ts"
import { toggleLikeId } from "@/store/modules/userStore.ts"
import classNames from "classnames"

/**
 * 虚拟列表的滚动根组件。
 *
 * rc-table 的 virtual 模式会把 components.body.wrapper 交给 rc-virtual-list 当滚动容器，
 * 这里把它替换成 .song-list-scroll 自身（必须转发 ref 和 style，rc-virtual-list 靠它定位）。
 * 这样整个表格只有一层滚动条，且滚动发生在虚拟列表内部，行数据才不会被全部渲染。
 */
const VirtualBody = React.forwardRef<HTMLDivElement, any>(
  ({ style, className, children, ...rest }, ref) => (
    <div
      {...rest}
      ref={ref}
      style={style}
      className={classNames("song-list-scroll", className)}
    >
      {children}
    </div>
  ),
)
VirtualBody.displayName = "VirtualBody"

/**
 * 歌曲列表
 *
 * 高度约定（重要）：
 * - 外层必须是 h-full，父级必须给出确定高度（父级 flex-1 + min-h-0）
 * - 滚动只在内部 .song-list-scroll 这一层发生，绝不向外溢出
 * - 只有传入 loadMore 时才启用"滚动到底加载更多"与底部哨兵
 */
function FSongList({
  playList,
  isLoading,
  hasMore = false,
  loadingMore = false,
  loadMore,
}: {
  playList: any[]
  isLoading: boolean
  hasMore?: boolean
  loadingMore?: boolean
  loadMore?: () => void
}) {
  const { userInfo, likeIds } = useAppSelector((state) => state.user)
  const { setCurrentId } = usePlayingMusic()

  const songInfo = useAppSelector((state) => state.playing.songInfo)
  const dispatch = useAppDispatch()

  //用 Set 代替数组 includes，O(1) 查找
  const likeSet = useMemo(() => new Set(likeIds), [likeIds])

  //创建防抖的 API 调用函数
  const debouncedLike = useMemo(
    () =>
      debounce(async (id: number, like: boolean) => {
        try {
          await likeSongAPI(String(id), like)
        } catch (error) {
          console.error("操作失败:", error)
          //接口失败则回滚本地状态
          dispatch(toggleLikeId({ id: String(id), liked: !like }))
        }
      }, 300),
    [dispatch],
  )

  //组件卸载时取消未执行的防抖函数
  useEffect(() => {
    return () => {
      debouncedLike.cancel()
    }
  }, [debouncedLike])

  //处理喜欢/取消喜欢
  const handleLike = (id: number, like: boolean) => {
    if (!userInfo?.userId) return
    //乐观更新全局缓存，播放器红心与列表同步
    dispatch(toggleLikeId({ id: String(id), liked: like }))
    debouncedLike(id, like)
  }

  //播放音乐
  const playMusic = (index) => {
    if (!playList?.length) return
    //先设置播放列表，再播放，避免 setMusicData 读取到空/旧列表
    dispatch(setPlayList(playList))
    //显式把当前列表传入，规避 redux 更新时序问题
    setCurrentId(index, playList)
  }

  //可视区容器（不负责滚动，只为虚拟列表提供高度）
  const containerRef = useRef<HTMLDivElement>(null)

  /**
   * 虚拟滚动需要明确的可视高度（px）。
   * 注意：scroll.y 传 0 会让虚拟列表一行都不渲染，所以初始值给一个合理高度，
   * 挂载后立刻用 ResizeObserver 校正。
   */
  const [virtualHeight, setVirtualHeight] = useState(400)
  useEffect(() => {
    const el = containerRef.current
    //容器只有在 loading 结束且列表非空时才渲染，所以这里必须能被重新触发
    if (!el) return
    const measure = () => {
      const h = el.clientHeight
      if (h > 0) setVirtualHeight(h)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
    //isLoading / 列表长度变化后容器可能才刚挂载，需要重新测量
  }, [isLoading, playList?.length])

  //切换歌单后把列表滚动回顶部
  //虚拟模式下滚动发生在 rc-virtual-list 内部，要通过 Table 实例的 scrollTo 来重置
  const tableRef = useRef<any>(null)
  useEffect(() => {
    tableRef.current?.scrollTo?.({ index: 0 })
  }, [playList])

  //滚动到底部时触发加载更多
  //虚拟模式下滚动发生在 rc-virtual-list 内部，外层观察不到，
  //所以直接监听 Table 的 onScroll，用"是否接近底部"来判断
  const loadMoreRef = useRef(loadMore)
  loadMoreRef.current = loadMore
  const hasMoreRef = useRef(hasMore)
  hasMoreRef.current = hasMore

  const handleTableScroll = (e: React.UIEvent<HTMLElement>) => {
    if (!loadMoreRef.current || !hasMoreRef.current) return
    //rc-table 虚拟模式传的是构造出来的事件对象，真实节点在 currentTarget 上
    const el = (e as any)?.currentTarget as HTMLElement | undefined
    if (!el || !el.scrollHeight) return
    //距底部小于 200px 时提前加载，滚动体验更顺滑
    const rest = el.scrollHeight - el.scrollTop - el.clientHeight
    if (rest < 200) loadMoreRef.current()
  }

  //定义列数据
  const columns = [
    {
      title: "#",
      dataIndex: "index",
      key: "id",
      //三位数序号（最多可能到 4 位）需要足够宽度，50px 减去左右 padding 只剩 18px 会换行
      width: 72,
      align: "center",
      render: (_, __, index) => {
        return (
          //强制单行，避免三位数在窄列里折行
          <span className={"whitespace-nowrap tabular-nums"}>
            {String(index + 1).padStart(2, "0")}
          </span>
        )
      },
    },
    {
      title: "标题",
      dataIndex: "name",
      key: "name",
      render: (_, record) => {
        return (
          <div className={"flex flex-col"}>
            <span
              className={classNames("font-bold text-gray-3", {
                "text-#ff3d89 drop-shadow-[0_0_10px_#ff3d89]":
                  record.id === songInfo?.id,
              })}
            >
              {record.name}
            </span>

            <div className="font-bold text-13px text-gray-3">
              {record.ar?.map((item, index) => (
                <span
                  key={item.id ?? `${item.name}-${index}`}
                  className={classNames("font-bold text-13px text-gray-3", {
                    "text-#ff3d89 drop-shadow-[0_0_10px_#ff3d89]":
                      record.id === songInfo?.id,
                  })}
                >
                  {item.name}
                  {index < record.ar.length - 1 && " /"}{" "}
                </span>
              ))}
            </div>
          </div>
        )
      },
    },
    {
      title: "专辑",
      dataIndex: ["al", "name"],
      key: "al.name",
    },
    {
      title: "喜欢",
      width: 80,
      align: "center",
      key: "actions",
      render: (_, record) => {
        const isLiked = likeSet.has(String(record.id))
        return (
          <i
            onClick={(e) => {
              e.stopPropagation() // 阻止事件冒泡
              handleLike(record.id, !isLiked)
            }}
            className={classNames("iconfont cursor-pointer text-gray-3", {
              "text-red-5": isLiked,
            })}
          >
            {isLiked ? "\ue8c3" : "\ue8ab"}
          </i>
        )
      },
    },
    {
      title: "时长",
      key: "duration",
      render: (_, record) => {
        const dt = record.dt ?? record.duration ?? 0
        const minutes = Math.floor(dt / 1000 / 60)
        const seconds = Math.floor((dt / 1000) % 60)
        return (
          <div>{`${minutes}:${seconds.toString().padStart(2, "0")}`}</div>
        )
      },
    },
  ]

  return (
    // 外层占满父级高度，且不参与溢出
    <div className="song-list-root h-full min-h-0 flex flex-col">
      <Spin className="h-full min-h-0 flex-1" spinning={isLoading}>
        {!isLoading && playList?.length > 0 ? (
          /**
           * 虚拟滚动
           * 歌单首屏可能一次拿到 1000 首（playlist/detail 内嵌 tracks），
           * 不虚拟化就是 1000 行 × 8 个 DOM 节点 ≈ 8000 个节点，
           * 光渲染就要几百毫秒，还会让滚动掉帧。
           * 交给 rc-virtual-list 后只渲染可视区内的十几行。
           *
           * 注意：虚拟模式下滚动条由 rc-virtual-list 内部提供，
           * 外层不能再加 overflow，否则会出现双重滚动条。
           */
          <>
            <div ref={containerRef} className="h-full min-h-0">
              <Table
                ref={tableRef}
                className={"custom-table w-90% m-auto"}
                rowKey={(record) => record.id}
                bordered={false}
                dataSource={playList}
                rowClassName={(record) =>
                  classNames("", { "row-active": record.id === songInfo?.id })
                }
                // @ts-ignore
                columns={columns}
                pagination={false}
                virtual
                //行高必须和实际渲染高度一致（td 上下各 16px padding + 两行文字 ≈ 75px），
                //否则虚拟列表按默认 ~47px 计算位置，行会重叠或错位
                listItemHeight={75}
                scroll={{ y: virtualHeight }}
                onScroll={handleTableScroll}
                components={{ body: { wrapper: VirtualBody as any } }}
                onRow={(_, index) => ({
                  onDoubleClick: () => playMusic(index),
                })}
              />
            </div>
            {/* 底部状态放在滚动区外，不参与虚拟列表行计算 */}
            {loadMore && (
              <div className="shrink-0 text-white/50 text-center py-2 text-13px">
                {hasMore
                  ? loadingMore
                    ? "加载中..."
                    : "上拉加载更多"
                  : `已加载全部 ${playList.length} 首`}
              </div>
            )}
          </>
        ) : (
          !isLoading && (
            <div className="flex justify-center items-center h-full py-20">
              歌单为空
            </div>
          )
        )}
      </Spin>
    </div>
  )
}

export default FSongList