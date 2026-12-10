import "./index.scss"
import { Menu, MenuProps } from "antd"
import { useLocation, useNavigate } from "react-router-dom"
import { useEffect, useState } from "react"
import { getUserPlayListAPI } from "@/apis/user.ts"
import { useAppSelector } from "@/store/hooks"

// 定义接口
interface PlayListItem {
  id: number
  name: string
}

const FMenu = () => {
  const navigation = useNavigate()

  const { userInfo } = useAppSelector((state) => state.user)
  const location = useLocation()
  const [uPlayList, setUPlayList] = useState<PlayListItem[]>([])
  const [selectedKeys, setSelectedKeys] = useState<string[]>(["/"])
  // 监听路由变化
  useEffect(() => {
    const element = document.querySelector(".scrollReset")
    if (element) {
      element.scrollTop = 0
    }
    const searchParams = new URLSearchParams(location.search)
    const playlistId = searchParams.get("id")
    if (playlistId) {
      setSelectedKeys([playlistId])
    } else {
      setSelectedKeys([location.pathname])
    }
  }, [location])
  const itemClick: MenuProps["onClick"] = ({ key }) => {
    const id = Number(key)
    if (!isNaN(id)) {
      navigation(`/playList?id=${id}`)
    } else {
      navigation(key)
    }
  }

  const getAllMenuItems = (): MenuProps["items"] => {
    const defaultItems: MenuProps["items"] = [
      {
        key: "/",
        label: "推荐",
        icon: <i className={"iconfont"}>&#xe618;</i>,
      },
      {
        key: "/recently",
        label: "最近播放",
        icon: <i className={"iconfont"}>&#xe676;</i>,
      },
      {
        type: "divider",
      },
    ]

    // 转换歌单为菜单项
    const playlistItems: MenuProps["items"] = uPlayList.map((item) => ({
      key: item.id,
      label: item.name,
    }))

    return [...defaultItems, ...playlistItems]
  }

  useEffect(() => {
    const getUserPlayList = async () => {
      try {
        const res = await getUserPlayListAPI(userInfo.userId)
        setUPlayList(res?.playlist || [])
      } catch (error) {
        //网络抖动时保留原有歌单，避免左侧菜单瞬间清空
        console.error("获取歌单失败:", error)
      }
    }
    if (userInfo?.userId) {
      getUserPlayList()
    } else {
      //未登录时清空歌单菜单
      setUPlayList([])
    }
  }, [userInfo?.userId])

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* 标题固定 */}
      <div
        className={
          "h-60px shrink-0 text-25px text-white flex justify-center line-height-85px font-['gete'] drag"
        }
      >
        Music
      </div>
      {/* 菜单占满剩余高度，歌单多时自己滚动 */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        <Menu
          selectedKeys={selectedKeys}
          className={
            "bg-[#1d1d1f]/95 backdrop-blur-md border-r border-white/5"
          }
          onClick={itemClick}
          mode="vertical"
          items={getAllMenuItems()}
        />
      </div>
    </div>
  )
}

export default FMenu
