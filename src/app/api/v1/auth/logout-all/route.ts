import {NextRequest,NextResponse} from "next/server";
import {getCurrentUser,destroyAllUserSessions} from "@/lib/auth";
import {isSameOrigin} from "@/lib/request-security";

export async function POST(request:NextRequest){
 if(!isSameOrigin(request))return NextResponse.json({error:"طلب غير صالح"},{status:403});
 const user=await getCurrentUser();
 if(!user)return NextResponse.json({error:"غير مصرح"},{status:401});
 await destroyAllUserSessions(user.id);
 return NextResponse.json({ok:true});
}
