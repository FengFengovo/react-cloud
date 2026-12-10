import request from "@/utils/index"

//获取每日推荐歌单
interface Recommend {
  recommend: any[]
}
export function getResourceAPI(): Promise<Recommend> {
  return request({
    url: "/recommend/resource",
  })
}
//获取每日推荐歌曲
export function getDailySongsAPI() {
  return request({
    url: "/recommend/songs",
  })
}
interface PlayListDetail {
  playlist: {
    id: number
    name: string
    coverImgUrl: string
    description: string
    creator: {
      avatarUrl: string
      nickname: string
    }
    createTime: number
    //歌单歌曲总数，用于分页判断
    trackCount: number
    //接口内嵌的前 1000 首完整曲目（字段与 track/all 一致）
    tracks?: any[]
    //完整曲目 id 列表
    trackIds?: { id: number }[]
  }
}
export function getListInfo(id): Promise<PlayListDetail> {
  return request({
    url: `/playlist/detail?id=${id}`,
  })
}
interface PlayList {
  songs: any[]
}
/**
 * 获取歌单歌曲（支持分页）
 * @param id     歌单 id
 * @param offset 偏移量，从 0 开始
 * @param limit  每页条数
 */
export function getPlayListAPI(
  id: string | number,
  offset = 0,
  limit = 200,
): Promise<PlayList> {
  return request({
    url: `/playlist/track/all?id=${id}&offset=${offset}&limit=${limit}`,
  })
}
