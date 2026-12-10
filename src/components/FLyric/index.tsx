import { useAppDispatch, useAppSelector } from "@/store/hooks.ts"
import { useEffect, useRef } from "react"
import Player from "@lrc-player/core"
import { setIsPlaying } from "@/store/modules/playingStore.ts"
import { getLyricAPI } from "@/apis/song.ts"
import { parseLrc, parseYrc } from "@lrc-player/parse"

const FLyric = ({ onClose, audioRef, onPlayerReady }) => {
  const isPlaying = useAppSelector((state) => state.playing.isPlaying)
  const songInfo = useAppSelector((state) => state.playing.songInfo)
  const playerRef = useRef<any>(null)
  //保存最新的播放状态，供切歌重建播放器时读取，避免闭包旧值
  const isPlayingRef = useRef(isPlaying)
  //歌词是否已灌入播放器。未就绪时调用 play() 会让内部 updateTime 读到 undefined
  const lyricReadyRef = useRef(false)
  const dispatch = useAppDispatch()

  useEffect(() => {
    isPlayingRef.current = isPlaying
  }, [isPlaying])

  //重置歌词滚动条位置
  useEffect(() => {
    const element = document.querySelector(".y-player-container")
    if (element) {
      element.scrollTop = 0
    }
  }, [songInfo?.id])

  //处理歌词播放器
  useEffect(() => {
    if (!songInfo?.id || !audioRef.current) return
    let disposed = false

    const container = document.querySelector(".geci")
    if (container) {
      container.innerHTML = ""
    }

    const player = new Player({
      click(time: number, index: number) {
        if (audioRef.current) {
          audioRef.current.currentTime = time
          audioRef.current.play()
          dispatch(setIsPlaying(true))
          player.syncIndex(index)
        }
      },
    })

    if (container) {
      player.mount(container, audioRef.current)
    }

    /**
     * 补一层实例级保护，兜住库的行号越界缺陷。
     *
     * 已定位的崩溃链路（@lrc-player/core dist/index.js）：
     *   updateIndex(index)  ->  wordRender._moveScroll(index)  ->  _getCurLine(index)
     *   ->  this.playerItem[index].clientHeight   // 第 255 行
     *
     * 其中 playerItem 是在 _updateLrc 渲染结束时用
     *   this.el.querySelectorAll(".y-player-container .y-player-scroll > *")
     * 一次性抓取的 **静态 NodeList**（第 210 行），它和歌词数组 lrc 的长度并不保证相等：
     *   - 行里带 wait 标记时会渲染成占位项，数量与 lrc 行对不上；
     *   - 切歌瞬间新歌词已灌入、但 DOM 尚未重建时，抓到的可能是旧列表甚至空列表；
     *   - 音频 currentTime 仍在推进，算出的 index 已经超过 playerItem.length。
     * 此时 playerItem[index] 为 undefined，读 .clientHeight 直接抛 TypeError，
     * 且该异常发生在 requestAnimationFrame 回调里，会打断整个歌词动画。
     *
     * 这里把 index 夹到 [0, playerItem.length - 1]，越界时直接跳过滚动，
     * 图片/文字照常渲染，只是这一帧不做平滑滚动，用户无感。
     */
    const rawUpdateIndex = player.updateIndex?.bind(player)
    if (rawUpdateIndex) {
      // @ts-ignore 覆盖实例方法
      player.updateIndex = (index: number, force = false) => {
        const items = player.wordRender?.playerItem
        const len = items?.length ?? 0
        // 没有可用行时完全不动，避免进入库内部继续解引用
        if (len === 0) return
        const safe = Number.isFinite(index) ? Math.min(Math.max(0, index), len - 1) : 0
        try {
          rawUpdateIndex(safe, force)
        } catch (e) {
          // 库内部 DOM 未就绪时偶发异常，不应影响播放
          console.warn("歌词滚动异常(已忽略):", e)
        }
      }
    }

    //将方法传递给父组件（进度条拖动后同步歌词位置）
    onPlayerReady?.({ syncIndex: () => player.syncIndex() })

    const getLyric = async () => {
      /**
       * 歌词处理完（成功/失败/无歌词）后同步播放状态。
       *
       * @ts-lrc-player/core 的 timeupdate 内部是 requestAnimationFrame 死循环，
       * 每帧执行 lrc[index].time；当歌词数组为空、或 index 越界（歌词已播完）时
       * lrc[index] 为 undefined，直接抛 TypeError。
       * 所以：只有确实灌入了非空歌词，才允许启动/恢复歌词播放。
       */
      const markReady = (hasLyric: boolean) => {
        if (disposed) return
        lyricReadyRef.current = hasLyric
        if (!hasLyric) return
        if (isPlayingRef.current) player.play()
        else player.pause()
      }

      try {
        const res = await getLyricAPI(songInfo.id)
        if (disposed) return

        /**
         * 这个库的命名和直觉完全相反，三处都要对上，别按字面猜：
         *   1) 解析函数：
         *        parseYrc(标准LRC)  -> 处理 "[00:32.900]歌词"，返回 {time,text,duration}
         *        parseLrc(逐字YRC)  -> 处理 "[0,6000](0,500)字..."，返回 {time,yrc:[...]}（带逐字片段）
         *   2) updateAudioLrc 的 type（源码注释原文）：
         *        yrc 表示逐行，lrc 表示逐字
         *   3) 渲染函数：
         *        type=yrc -> _generateYrcLineHtml 用 line.text
         *        type=lrc -> _generateLyricsLineHtml 用 line.yrc.map(...)（必须带 yrc 数组）
         *
         * 组合错了会直接抛错：给标准 LRC 传 type=lrc，渲染时读 line.yrc.map 就是 undefined[0]。
         * 正确配对：标准LRC <-> parseYrc <-> type="yrc"
         *           逐字YRC <-> parseLrc <-> type="lrc"
         *
         * 另外 /lyric/new 的 lrc.lyric 里会混入 {"t":0,"c":[{"tx":"作词: "}]} 这类 JSON 行，要先剔除。
         */
        const yrcRaw = res?.yrc?.lyric?.trim()
        const lrcRaw = res?.lrc?.lyric?.trim()
        const isWordByWord = Boolean(yrcRaw)

        const rawLyric = isWordByWord ? yrcRaw : lrcRaw
        if (!rawLyric) {
          //纯音乐等无歌词场景：不启动歌词播放，避免空数组驱动动画帧
          markReady(false)
          return
        }

        //去掉 JSON 元信息行（作词/作曲等）
        const lyrics = rawLyric
          .split("\n")
          .filter((line) => !line.trim().startsWith("{"))
          .join("\n")
          .trim()

        const parsedLrc = isWordByWord
          ? parseLrc(lyrics)
          : parseYrc(lyrics + "\n")
        const type = isWordByWord ? "lrc" : "yrc"

        //解析结果必须真的有内容，否则交给播放器会读到 undefined
        const hasLines = Array.isArray(parsedLrc) && parsedLrc.length > 0
        if (!hasLines) {
          markReady(false)
          return
        }

        if (container) {
          container.innerHTML = ""
        }
        // @ts-ignore
        player.updateAudioLrc(parsedLrc, type)
        markReady(true)
      } catch (err) {
        console.error("获取歌词失败:", err)
        markReady(false)
      }
    }

    playerRef.current = player
    lyricReadyRef.current = false

    /**
     * 兜住库本身的越界缺陷。
     * @lrc-player/core 的 timeupdate 每帧读 lrc[index].time，但 updateIndex 不做边界检查，
     * 歌词播到最后一行后 index 会继续 +1，读 undefined.time 抛 TypeError。
     * 这里在音频即将结束时提前停掉歌词动画，避开越界的那一帧。
     */
    const audio = audioRef.current
    const guardEnd = () => {
      if (!audio || !Number.isFinite(audio.duration)) return
      //距结尾 0.3s 内就不再驱动歌词
      if (audio.duration - audio.currentTime <= 0.3) {
        try {
          player.pause()
        } catch {
          /* 已停止时忽略 */
        }
      }
    }
    audio?.addEventListener("timeupdate", guardEnd)

    getLyric()

    return () => {
      disposed = true
      audio?.removeEventListener("timeupdate", guardEnd)
      if (container) {
        container.innerHTML = ""
      }
      playerRef.current = null
    }
  }, [songInfo?.id, audioRef, dispatch, onPlayerReady])

  //播放/暂停状态同步
  useEffect(() => {
    const player = playerRef.current
    //没有有效歌词时不能驱动歌词动画，否则内部 updateTime 会读到 undefined.time
    if (!player || !lyricReadyRef.current) return
    if (isPlaying) {
      player.play()
    } else {
      player.pause()
    }
  }, [isPlaying])

  return (
    <div className="relative z-10 container m-auto  h-full  ">
      <div className="flex items-center justify-around h-full">
        <div className={"flex flex-col"}>
          <i
            onClick={onClose}
            className="iconfont text-35px text-white  transition-all duration-500 hover:bg-white/8 hover:backdrop-blur-3xl cursor-pointer"
          >
            &#xe626;
          </i>
        </div>

        <div>
          <img
            src={songInfo?.al?.picUrl}
            className="w-320px h-320px rounded-lg shadow-2xl transition-all duration-500"
            alt={songInfo?.name}
          />
          <div className={"mt-4 w-320px text-white truncate"}>
            <span className="text-2xl  text-white font-bold">
              {songInfo?.name}
            </span>
            <div className="text-white text-lg opacity-80">
              {songInfo?.ar?.map((item, index) => (
                <span key={`${item.name}-${index}`}>
                  {" "}
                  {item.name}
                  {index < songInfo.ar.length - 1 && " /"}
                </span>
              ))}
            </div>
            <div className="text-1em text-gray-2 opacity-80">
              专辑：{songInfo?.al?.name}
            </div>
          </div>
        </div>

        <div className="text-center text-white h-400px">
          <div className="geci overflow-auto h-full scroll-hidden" />
        </div>
      </div>
    </div>
  )
}
export default FLyric