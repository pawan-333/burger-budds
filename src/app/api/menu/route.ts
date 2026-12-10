import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import {
  ALLOWED_DIETS,
  isMissingCatalogError,
  type MenuDiet,
  sanitizeImageUrl,
  validateAddonGroupsPayload,
  validateNewItemPayload,
  type ValidatedAddonGroupInput,
} from '@/lib/menu-admin';
import { validateTimingsPatch } from '@/lib/outlet-hours';
import { getMenuBundle } from '@/lib/server-db';
export const dynamic='force-dynamic';

async function syncCentralMenuItem(
  client: NonNullable<Awaited<ReturnType<typeof authorize>>>['client'],
  outletId: string,
  legacyItemId: string,
  centralPatch: Record<string, unknown>
) {
  if (!Object.keys(centralPatch).length) return;
  const { data: link, error: linkErr } = await client
    .from('outlet_menu_items')
    .select('item_id')
    .eq('outlet_id', outletId)
    .eq('legacy_item_id', legacyItemId)
    .maybeSingle();
  if (linkErr) {
    if (isMissingCatalogError(linkErr)) return;
    throw linkErr;
  }
  if (!link?.item_id) return;
  const { error: centralErr } = await client.from('menu_items').update(centralPatch).eq('id', link.item_id);
  if (centralErr && !isMissingCatalogError(centralErr)) throw centralErr;
}

async function insertAddonGroups(
  client: NonNullable<Awaited<ReturnType<typeof authorize>>>['client'],
  itemId: string,
  groups: ValidatedAddonGroupInput[]
) {
  const inserted: Array<{
    id: string;
    item_id: string;
    name: string;
    min_select: number;
    max_select: number;
    addons: Array<{ id: string; group_id: string; name: string; price: number; diet: MenuDiet }>;
  }> = [];
  for (const group of groups) {
    const { data: groupRow, error: groupErr } = await client
      .from('addon_groups')
      .insert({ item_id: itemId, name: group.name, min_select: group.min_select, max_select: group.max_select })
      .select()
      .single();
    if (groupErr || !groupRow) {
      if (inserted.length) {
        await client.from('addon_groups').delete().in('id', inserted.map((g) => g.id));
      }
      throw groupErr || new Error('Failed to save add-on group.');
    }
    const { data: addonRows, error: addonErr } = await client
      .from('addons')
      .insert(group.addons.map((a) => ({ group_id: groupRow.id, name: a.name, price: a.price, diet: a.diet })))
      .select();
    if (addonErr || !addonRows) {
      await client.from('addon_groups').delete().in('id', [...inserted.map((g) => g.id), groupRow.id]);
      throw addonErr || new Error('Failed to save add-on options.');
    }
    inserted.push({ ...groupRow, addons: addonRows });
  }
  return inserted;
}

export async function GET(req:NextRequest) {
 try{return NextResponse.json(await getMenuBundle(req.nextUrl.searchParams.get('outlet') || undefined),{headers:{'Cache-Control':'no-store'}});}
 catch{return NextResponse.json({error:'Menu unavailable. Choose another outlet.'},{status:404});}
}
export async function PATCH(req:NextRequest) {
 try {
 const body=await req.json(); const {outlet}=await getMenuBundle(body.outletSlug);
 const access=await authorize(outlet.id,false,req); if(!access)return NextResponse.json({error:'Staff access required.'},{status:403});
 const {client}=access;
 if(body.action==='update_outlet') {
 const patch:Record<string,unknown>={};
 if(typeof body.is_open==='boolean'){
 patch.is_open=body.is_open;
 patch.pause_until=null;
 if(body.is_open && outlet.status==='paused') patch.status='active';
 }
 if(typeof body.delivery_enabled==='boolean')patch.delivery_enabled=body.delivery_enabled;
 if(Number.isInteger(body.prep_time_min)&&body.prep_time_min>0&&body.prep_time_min<=120)patch.prep_time_min=body.prep_time_min;
 if(body.pause_minutes!==undefined){
 if(!Number.isInteger(body.pause_minutes)||body.pause_minutes<0||body.pause_minutes>1440)return NextResponse.json({error:'Invalid pause duration.'},{status:400});
 patch.pause_until=body.pause_minutes?new Date(Date.now()+body.pause_minutes*60000).toISOString():null;
 if(body.pause_minutes===0){
 patch.is_open=true;
 if(outlet.status==='paused') patch.status='active';
 }
 }
 if(body.timings!==undefined){
 const valid=validateTimingsPatch(body.timings?.open,body.timings?.close);
 if(!valid)return NextResponse.json({error:'Enter valid opening and closing times (24-hr HH:MM, open and close must differ).'},{status:400});
 patch.timings=valid;
 if(outlet.opening_hours && Object.keys(outlet.opening_hours).length>0){
 patch.opening_hours=Object.fromEntries(Object.keys(outlet.opening_hours).map(day=>[day,valid]));
 }
 }
 if(!Object.keys(patch).length)throw Error('Invalid update');
 const {data,error}=await client.from('outlets').update(patch).eq('id',outlet.id).select().single();if(error)throw error;
 return NextResponse.json({ok:true,outlet:data},{headers:{'Cache-Control':'no-store'}});
 }
 if(body.action==='create_item') {
 const valid=validateNewItemPayload(body);
 if('error' in valid)return NextResponse.json({error:valid.error},{status:400});
 const validAddons=body.addonGroups!==undefined?validateAddonGroupsPayload(body.addonGroups):[];
 if(!Array.isArray(validAddons))return NextResponse.json({error:validAddons.error},{status:400});
 const {data:category,error:catErr}=await client.from('categories').select('id,name').eq('id',valid.categoryId).eq('outlet_id',outlet.id).maybeSingle();
 if(catErr||!category)return NextResponse.json({error:'Selected category not found in this outlet.'},{status:400});
 const {data:created,error:insertErr}=await client.from('items').insert({
 outlet_id:outlet.id,category_id:category.id,name:valid.name,description:valid.description,
 price:valid.price,diet:valid.diet,image_url:valid.imageUrl,is_available:true,sort_order:100,
 }).select('*, variants:item_variants(*), addon_groups(*, addons(*))').single();
 if(insertErr||!created)throw insertErr || new Error('Could not create item.');
 const addonGroups=validAddons.length?await insertAddonGroups(client,created.id,validAddons):[];
 const {error:centralErr}=await client.from('menu_items').insert({
 id:created.id,name:valid.name,description:valid.description,price:valid.price,diet:valid.diet,
 image_url:valid.imageUrl,category_name:category.name,variants:[],addon_groups:addonGroups,
 });
 if(centralErr && !isMissingCatalogError(centralErr))throw centralErr;
 if(!centralErr){
 const {error:linkErr}=await client.from('outlet_menu_items').insert({
 outlet_id:outlet.id,item_id:created.id,legacy_item_id:created.id,available:true,sort_order:100,
 });
 if(linkErr && !isMissingCatalogError(linkErr))throw linkErr;
 }
 return NextResponse.json({ok:true,item:{...created,addon_groups:addonGroups}},{headers:{'Cache-Control':'no-store'}});
 }
 if(body.action==='save_addons') {
 if(typeof body.itemId!=='string'||!body.itemId)return NextResponse.json({error:'Invalid item.'},{status:400});
 const validAddons=validateAddonGroupsPayload(body.addonGroups);
 if(!Array.isArray(validAddons))return NextResponse.json({error:validAddons.error},{status:400});
 const {data:target,error:lookup}=await client.from('items').select('id').eq('id',body.itemId).eq('outlet_id',outlet.id).maybeSingle();
 if(lookup||!target)return NextResponse.json({error:'Item not found in this outlet.'},{status:404});
 const {data:existingGroups,error:existingErr}=await client.from('addon_groups').select('id').eq('item_id',target.id);
 if(existingErr)throw existingErr;
 const oldIds=(existingGroups||[]).map((g:{id:string})=>g.id);
 const inserted=validAddons.length?await insertAddonGroups(client,target.id,validAddons):[];
 if(oldIds.length){
 const {error:delErr}=await client.from('addon_groups').delete().in('id',oldIds).eq('item_id',target.id);
 if(delErr)throw delErr;
 }
 await syncCentralMenuItem(client,outlet.id,target.id,{addon_groups:inserted});
 return NextResponse.json({ok:true,addonGroups:inserted},{headers:{'Cache-Control':'no-store'}});
 }
 if(body.action==='update_item'||body.action==='toggle_category_stock') {
 const {data:targets,error:lookup}=await (body.action==='update_item'?client.from('items').select('id').eq('id',body.itemId):client.from('items').select('id').eq('category_id',body.categoryId)).eq('outlet_id',outlet.id);
 if(lookup||!targets?.length)throw Error('Item not in outlet');
 const outletMenuPatch:Record<string,unknown>={};
 const legacy:Record<string,unknown>={};
 const central:Record<string,unknown>={};
 if(typeof body.is_available==='boolean'){outletMenuPatch.available=body.is_available;legacy.is_available=body.is_available;}
 if(body.price!==undefined) {
 if(!access.brand&&!outlet.allow_price_override)return NextResponse.json({error:'Brand permission required for price changes.'},{status:403});
 if(!Number.isFinite(body.price)||body.price<0||body.price>100000)throw Error('Invalid price');
 outletMenuPatch.price_override=body.price;legacy.price=body.price;
 }
 if(body.image_url!==undefined){
 const safeUrl=sanitizeImageUrl(body.image_url);
 if(!safeUrl)return NextResponse.json({error:'Invalid image URL.'},{status:400});
 legacy.image_url=safeUrl;central.image_url=safeUrl;
 }
 if(typeof body.name==='string'){
 const name=body.name.trim();if(name.length<2||name.length>100)return NextResponse.json({error:'Item name must be 2 to 100 characters.'},{status:400});
 legacy.name=name;central.name=name;
 }
 if(typeof body.description==='string'){
 const desc=body.description.trim();if(desc.length>400)return NextResponse.json({error:'Description must be 400 characters or fewer.'},{status:400});
 legacy.description=desc;central.description=desc;
 }
 if(body.diet!==undefined){
 if(!ALLOWED_DIETS.includes(body.diet as MenuDiet))return NextResponse.json({error:'Invalid diet type.'},{status:400});
 legacy.diet=body.diet;central.diet=body.diet;
 }
 if(!Object.keys(legacy).length)throw Error('Invalid item update');
 const {error:projection}=await client.from('items').update(legacy).eq('outlet_id',outlet.id).in('id',targets.map(i=>i.id));if(projection)throw projection;
 if(Object.keys(outletMenuPatch).length){
 const {error}=await client.from('outlet_menu_items').update(outletMenuPatch).eq('outlet_id',outlet.id).in('legacy_item_id',targets.map(i=>i.id));
 if(error && !isMissingCatalogError(error))throw error;
 }
 if(Object.keys(central).length&&body.action==='update_item'){
 await syncCentralMenuItem(client,outlet.id,targets[0].id,central);
 }
 return NextResponse.json({ok:true},{headers:{'Cache-Control':'no-store'}});
 }
 return NextResponse.json({error:'Unknown action'},{status:400});
 } catch{return NextResponse.json({error:'Unable to update. Check outlet and migration setup.'},{status:400});}
}
