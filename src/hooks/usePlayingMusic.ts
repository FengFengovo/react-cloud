// hooks/usePlayingMusic.ts
import { useRef } from "react"
import { useAppDispatch, useAppSelector } from "@/store/hooks"
import {
  setCurrentIndex,
  setCurrentUrl,
  setSongInfo,
} from "@/store/modules/playingStore.ts"
import { getMusicInfoAPI, getMusicUrlAPI } from "@/apis/song.ts"

function usePlayingMusic() {
  const dispatch = useAppDispatch()

  const currentIndex = useAppSelector((state) => state.playing.currentIndex)
  const currentUrl = useAppSelector((state) => state.playing.currentUrl)
  const playList = useAppSelector((state) => state.playing.playList)

  // 记录最后一次请求的序号，用于丢弃过期响应（快速切歌时避免旧请求覆盖新歌曲）
  const requestSeqRef = useRef(0)

  /**
   * 播放指定索引的歌曲
   * @param index 目标索引
   * @param list  可选，显式指定播放列表。用于刚设置播放列表、
   *              store 尚未更新时的场景，避免读到旧数组导致崩溃
   */
  const setMusicData = async (index: number, list?: any[]) => {
    const songs = list ?? playList
    if (!songs?.length) {
      console.warn("播放列表为空，无法播放")
      return
    }
    // 索引越界保护
    if (index < 0 || index >= songs.length) {
      console.warn(`播放索引越界: ${index}`)
      return
    }

    const song = songs[index]
    const currentId = song?.id
    if (!currentId || currentId === "0") {
      console.warn("该歌曲无版权或 id 无效，已跳过")
      return
    }

    const seq = ++requestSeqRef.current
    try {
      const [urlRes, songInfoRes] = await Promise.all([
        getMusicUrlAPI(currentId),
        getMusicInfoAPI(currentId),
      ])
      // 如果期间又发起了新的切歌请求，丢弃本次结果
      if (seq !== requestSeqRef.current) return

      const url = urlRes?.data?.[0]?.url
      if (!url) {
        console.warn("该歌曲暂无可用音源，可能受版权限制")
        return
      }
      dispatch(setCurrentIndex(index))
      dispatch(setCurrentUrl(url))
      dispatch(setSongInfo(songInfoRes?.songs?.[0]))
    } catch (error) {
      console.error("获取音乐信息失败:", error)
    }
  }

  const playNextMusic = async () => {
    if (!playList?.length) return
    const nextIndex =
      currentIndex + 1 < playList.length ? currentIndex + 1 : 0
    await setMusicData(nextIndex)
  }

  const playPrevMusic = async () => {
    if (!playList?.length) return
    const prevIndex =
      currentIndex - 1 >= 0 ? currentIndex - 1 : playList.length - 1
    await setMusicData(prevIndex)
  }

  return {
    playingUrl: currentUrl,
    setCurrentId: setMusicData,
    playNextMusic,
    playPrevMusic,
  }
}

export default usePlayingMusic