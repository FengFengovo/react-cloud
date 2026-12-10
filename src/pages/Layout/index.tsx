import FMenu from "@/components/FMenu"
import "./index.scss"
import { Outlet } from "react-router-dom"
import FPlayer from "@/components/FPlayer"
import FHeader from "@/components/FHeader"
import { useEffect } from "react"
import { fetchUserInfo } from "@/store/modules/userStore.ts"
import { useAppDispatch } from "@/store/hooks.ts"

/**
 * 整体布局（根节点纵向两段）
 *
 *  ┌──────────────────────────────────┐
 *  │ 主体区 flex-1 min-h-0             │
 *  │  ┌────────┬────────────────────┐ │
 *  │  │ Sider  │ Header  固定 60px   │ │
 *  │  │ 205px  ├────────────────────┤ │
 *  │  │        │ Content            │ │  flex-1 min-h-0 overflow-hidden
 *  │  │        │  └─ Outlet 页面     │ │  页面内部自己滚动
 *  │  └────────┴────────────────────┘ │
 *  ├──────────────────────────────────┤
 *  │ 播放器  固定 65px  shrink-0        │
 *  └──────────────────────────────────┘
 *
 * 高度约束三原则（避免"列表把播放器顶出去"）：
 * 1. 根节点定高 h-100vh + flex-col
 * 2. 所有 flex 子容器都加 min-h-0，否则 min-height:auto 会阻止收缩
 * 3. 只允许最内层一个容器 overflow-y-auto，中间层一律 overflow-hidden
 */
const CloudLayout = () => {
  const dispatch = useAppDispatch()
  useEffect(() => {
    dispatch(fetchUserInfo())
  }, [])
  return (
    <div className="h-100vh w-100vw flex flex-col overflow-hidden bg-[#13131aff]">
      {/* 主体区：菜单 + 右侧内容，占据播放器以外的全部高度 */}
      <div className="flex-1 min-h-0 flex flex-row">
        {/* 左侧菜单：固定宽度 */}
        <div className="w-205px h-full shrink-0 bg-[#1d1d1f] border-r border-white/5">
          <FMenu />
        </div>

        {/* 右侧：头部 + 内容，纵向排列 */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col">
          <div className="shrink-0 h-60px bg-[#13131aff]">
            <FHeader />
          </div>
          {/* Content 只负责给出确定高度，滚动由页面内部处理 */}
          <div className="bg-[#13131aff] flex-1 min-h-0 overflow-hidden">
            <Outlet />
          </div>
        </div>
      </div>

      {/* 播放器：固定高度，不参与伸缩 */}
      <div className="shrink-0 w-full h-65px">
        <FPlayer />
      </div>
    </div>
  )
}
export default CloudLayout