import { useEffect } from "react"
import { useAppDispatch, useAppSelector } from "@/store/hooks"
import { setIsPlaying } from "@/store/modules/playingStore.ts"
import { likeSongAPI } from "@/apis/song.ts"
import { toggleLikeId } from "@/store/modules/userStore.ts"
import usePlayingMusic from "@/hooks/usePlayingMusic.ts"
import classNames from "classnames"
import type { RootState } from "@/store"

const PlayerCenter = ({ audioRef }) => {
  const isPlaying = useAppSelector((state) => state.playing.isPlaying)
  const currentUrl = useAppSelector((state) => state.playing.currentUrl)
  const songInfo = useAppSelector((state: RootState) => state.playing.songInfo)
  const userInfo = useAppSelector((state) => state.user.userInfo)
  const likeIds = useAppSelector((state) => state.user.likeIds)
  const dispatch = useAppDispatch()
  const { playNextMusic, playPrevMusic } = usePlayingMusic()

  //喜欢状态直接由全局 likeIds 推导，避免额外请求与状态不一致
  const loveStatus = songInfo?.id ? likeIds.includes(String(songInfo.id)) : false

  // URL 变化（换歌）时视为进入播放状态
  useEffect(() => {
    if (currentUrl) {
      dispatch(setIsPlaying(true))
    }
  }, [currentUrl, dispatch])

  const changePlayerStatus = () => {
    if (!audioRef.current) return
    const audio = audioRef.current
    if (isPlaying) {
      audio.pause()
      dispatch(setIsPlaying(false))
    } else if (currentUrl) {
      audio
        .play()
        .then(() => dispatch(setIsPlaying(true)))
        .catch((err) => {
          console.error("播放失败:", err)
          dispatch(setIsPlaying(false))
        })
    }
  }
  const next = () => {
    playNextMusic()
  }
  const Prev = () => {
    playPrevMusic()
  }
  const likeSong = async () => {
    if (!songInfo?.id) return
    if (!userInfo?.userId) {
      //未登录不发请求，避免 /like 401
      return
    }
    const nextLiked = !loveStatus
    try {
      await likeSongAPI(String(songInfo.id), nextLiked)
      //同步全局喜欢缓存
      dispatch(toggleLikeId({ id: String(songInfo.id), liked: nextLiked }))
    } catch (e) {
      console.error("切换喜欢状态失败:", e)
    }
  }
  return (
    <div className="flex items-center">
      <i className="iconfont text-25px mx-40px text-white hover:text-[#fa3d49] transition-all duration-300 hover:scale-110 cursor-pointer">
        &#xe68c;
      </i>
      <i
        className="iconfont text-30px text-white hover:text-[#fa3d49] transition-all duration-300 hover:scale-110 cursor-pointer"
        onClick={Prev}
      >
        &#xe63c;
      </i>
      <i
        className="iconfont text-35px mx-40px text-white hover:text-[#fa3d49] transition-all duration-300 hover:scale-110 cursor-pointer "
        onClick={changePlayerStatus}
      >
        {isPlaying ? "\ue63b" : "\ue63a"}
      </i>
      <i
        className="iconfont text-30px text-white hover:text-[#fa3d49] transition-all duration-300 hover:scale-110 cursor-pointer"
        onClick={next}
      >
        &#xe63e;
      </i>
      <i
        className={classNames(
          "iconfont text-25px mx-40px text-gray-1 hover:text-[#fa3d49] transition-all duration-300 hover:scale-110 cursor-pointer",
          { "text-red-5": loveStatus },
        )}
        onClick={likeSong}
      >
        {loveStatus ? "\ue8c3" : "\ue8ab"}
      </i>
    </div>
  )
}
export default PlayerCenter