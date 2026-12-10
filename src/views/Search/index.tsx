import FSongList from "@/components/FSongList";
import {useSearchParams} from "react-router-dom";
import useGetList from "@/components/FSongList/useGetList.ts";
const Search =()=>{
    const [searchParams]= useSearchParams()
    const {playList,isLoading} = useGetList()
    //从路由参数中提取出关键字
    const key = searchParams.get('key');
    return (
        <div className={'h-full flex flex-col overflow-hidden'}>
            {/* 标题固定，不参与滚动 */}
            <div className={'text-white w-90% m-auto pl-12px py-30px text-30px shrink-0'}>
                “{key}”的相关搜索如下
            </div>
            {/* 列表区占满剩余高度，自己滚动 */}
            <div className={'flex-1 min-h-0'}>
                <FSongList playList={playList} isLoading={isLoading}/>
            </div>
        </div>
    )
}
export default Search;