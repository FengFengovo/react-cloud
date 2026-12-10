import "./index.scss"
import { Slider } from "antd"

import PlayerLeft from "@/components/FPlayer/Left"
import PlayerRight from "@/components/FPlayer/Right"
import PlayerCenter from "@/components/FPlayer/Center"
import { useAppSelector } from "@/store/hooks"
import { useCallback, useEffect, useRef, useState } from "react"
import FPopupPage from "@/components/FPopupPage"

import usePlayingMusic from "@/hooks/usePlayingMusic.ts"
import { useAppDispatch } from "@/store/hooks"
import { setIsPlaying, setshowPopurPage } from "@/store/modules/playingStore"

const FPlayer = () => {
  const dispatch = useAppDispatch()
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const currentUrl = useAppSelector((state) => state.playing.currentUrl)
  const [progress, setProgress] = useState(0)
  const showPopurPage = useAppSelector((state) => state.playing.showPopurPage)
  const { playNextMusic } = usePlayingMusic()
  const songInfo = useAppSelector((state) => state.playing.songInfo)

  //用 ref 保存最新的切歌函数，避免 ended 监听因闭包拿到旧函数
  const playNextRef = useRef(playNextMusic)
  useEffect(() => {
    playNextRef.current = playNextMusic
  }, [playNextMusic])

  //存储子组件方法（拖进度条后同步歌词），用 ref 避免无谓重渲染
  const playerMethodsRef = useRef<{ syncIndex: () => void } | null>(null)
  const handlePlayerReady = useCallback(
    (methods: { syncIndex: () => void }) => {
      playerMethodsRef.current = methods
    },
    [],
  )

  // 换歌时先暂停再切换 src，避免旧音源继续播放
  useEffect(() => {
    const audio = audioRef.current
    if (!audio || !currentUrl) return
    audio.pause()
    audio.src = currentUrl
    audio.load()
    audio
      .play()
      .then(() => dispatch(setIsPlaying(true)))
      .catch((err) => {
        //自动播放被拦截或音源不可用，把状态同步为真实的暂停态
        console.error("播放失败:", err)
        dispatch(setIsPlaying(false))
      })
  }, [currentUrl, dispatch])

  // 进度条同步
  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    const handleTimeUpdate = () => {
      if (audio.duration > 0) {
        setProgress((audio.currentTime / audio.duration) * 100)
      }
    }
    audio.addEventListener("timeupdate", handleTimeUpdate)
    return () => {
      audio.removeEventListener("timeupdate", handleTimeUpdate)
    }
  }, [])

  // 播放结束自动下一首 + 真实播放状态同步（只注册一次，内部通过 ref 调用最新函数）
  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    const handleEnded = () => {
      playNextRef.current()
    }
    const handlePlay = () => dispatch(setIsPlaying(true))
    const handlePause = () => dispatch(setIsPlaying(false))
    audio.addEventListener("ended", handleEnded)
    audio.addEventListener("play", handlePlay)
    audio.addEventListener("pause", handlePause)
    return () => {
      audio.removeEventListener("ended", handleEnded)
      audio.removeEventListener("play", handlePlay)
      audio.removeEventListener("pause", handlePause)
    }
  }, [dispatch])

  // 处理进度条改变
  const handleSliderChange = (value) => {
    const audio = audioRef.current
    if (audio && audio.duration > 0) {
      audio.currentTime = (value / 100) * audio.duration
      setProgress(value)
      // 同步歌词位置
      playerMethodsRef.current?.syncIndex()
    }
  }

  return (
    <div
      className={
        "h-full bg-[#212121ff] w-full flex flex-col overflow-hidden relative"
      }
    >
      {/* 进度条绝对定位在顶部，不占用 65px 容器的高度 */}
      <div className="absolute top-0 left-0 w-full h-10px z-10">
        <Slider
          className={"w-99.5% !m-0"}
          tooltip={{ open: false }}
          value={progress}
          onChange={handleSliderChange}
        />
        <audio ref={audioRef} />
      </div>

      <div
        onClick={(e) => {
          // 如果点击的是背景（当前div），而不是其子元素
          if (e.target === e.currentTarget && songInfo) {
            dispatch(setshowPopurPage(true))
          }
        }}
        className={
          "flex flex justify-between items-center w-99% m-auto rounded-xl overflow-hidden h-60px bg-[#212121ff] mt-6px"
        }
      >
        <PlayerLeft />
        <PlayerCenter audioRef={audioRef} />
        <PlayerRight audioRef={audioRef} />
      </div>

      <FPopupPage
        audioRef={audioRef}
        isShow={showPopurPage}
        onPlayerReady={handlePlayerReady}
      />
    </div>
  )
}

export default FPlayer