import FSongList from "@/components/FSongList"
import useGetList from "@/components/FSongList/useGetList.ts"
import dayjs from "dayjs"

function PlayList() {
  const { info, playList, isLoading, hasMore, loadingMore, loadMore } =
    useGetList()

  //歌单信息可能比歌曲列表晚到，这里只给头部做占位，不阻塞列表渲染
  return (
    <div className={"text-white flex flex-col h-full w-100% m-auto"}>
      {/* 头部固定，信息未到时显示占位，避免整页 waiting */}
      <div className={"w-90% m-auto flex mt-20px mb-20px shrink-0"}>
        <div className={"flex"}>
          {info ? (
            <img
              className={"h-200px w-200px rounded-xl object-cover"}
              src={info?.coverImgUrl}
              alt={info?.name}
            />
          ) : (
            <div className={"h-200px w-200px rounded-xl bg-white/5"} />
          )}
        </div>
        <div className={"flex flex-col justify-around ml-15px min-w-0"}>
          <div className={"text-17px iconfont-bold"}>
            {info?.name ?? (
              <span className={"inline-block h-20px w-160px bg-white/5 rounded"} />
            )}
          </div>
          <div className={"text-14px text-gray line-clamp-2"}>
            {info?.description}
          </div>
          <div className={"text-14px flex items-center"}>
            {info ? (
              <>
                <img
                  className={"w-30px h-30px rounded-full"}
                  src={info?.creator.avatarUrl}
                  alt=""
                />
                <div className={"mx-10px"}>{info?.creator.nickname}</div>
                <div>{dayjs(info?.createTime).format("YYYY-MM-DD")}创建</div>
                {info?.trackCount ? (
                  <div className={"ml-10px text-gray"}>
                    共 {info.trackCount} 首
                  </div>
                ) : null}
              </>
            ) : (
              <span
                className={"inline-block h-16px w-200px bg-white/5 rounded"}
              />
            )}
          </div>
        </div>
      </div>

      {/* 列表区域自行滚动，避免与外层形成双重滚动条 */}
      <div className={"flex-1 min-h-0"}>
        <FSongList
          isLoading={isLoading}
          playList={playList}
          hasMore={hasMore}
          loadingMore={loadingMore}
          loadMore={loadMore}
        />
      </div>
    </div>
  )
}

export default PlayList