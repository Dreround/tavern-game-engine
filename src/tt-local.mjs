// TT-SLG transport. Never fall through to another provider or the active chat.
const base = 'http://127.0.0.1:3425/v1';
const model = 'local35b/koboldcpp/Qwen3.5-35B-A3B-Q4_K_M';
const context = () => globalThis.SillyTavern.getContext();
export function checkConnection(ctx = context()) {
    const o = ctx.chatCompletionSettings;
    if (ctx.mainApi !== 'openai' || o?.chat_completion_source !== 'custom' ||
        o.custom_url?.replace(/\/$/, '') !== base || o.custom_model !== model ||
        o.reverse_proxy || o.custom_include_headers || o.custom_include_body ||
        o.custom_exclude_body || ctx.getChatCompletionModel() !== model) {
        throw Error('请在 TT 选择本机 Magpie 的 Qwen3.5-35B-A3B-Q4_K_M。');
    }
    return model;
}

let queue = Promise.resolve();
export function ttRequest(messages, {signal, maxTokens = 512} = {}) {
    const run = queue.then(async () => {
        signal?.throwIfAborted();
        const ctx = context();
        checkConnection(ctx);
        const controller = new AbortController();
        const stop = () => controller.abort();
        signal?.addEventListener('abort', stop, {once:true});
        const timer = setTimeout(stop, 180000);
        try {
            const response = await ctx.ChatCompletionService.processRequest({
                type:'quiet', stream:false, chat_completion_source:'custom',
                custom_api_format:'openai_compat', custom_url:base, model,
                temperature:0.1, max_tokens:Math.min(2048, maxTokens), messages,
            }, {}, false, controller.signal);
            signal?.throwIfAborted();
            checkConnection();
            if (response?.model !== model) throw Error('TT 返回的模型与本地配置不一致');
            const r = response.choices?.[0];
            if (!r?.message?.content || r.finish_reason === 'length') throw Error('输出为空或被截断');
            try {
                return JSON.parse(r.message.content.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,''));
            } catch { throw Error('模型没有返回有效的 JSON'); }
        } catch (err) {
            signal?.throwIfAborted();
            if (controller.signal.aborted) throw Error('本步等待超过 3 分钟');
            throw err;
        } finally {
            clearTimeout(timer);
            signal?.removeEventListener('abort',stop);
        }
    });
    queue = run.catch(()=>{});
    return run;
}

export async function cardContext(avatar) {
    const ctx = context();
    const index = ctx.characters.findIndex(c=>c.avatar===avatar);
    if (index<0) throw Error('请先选择角色卡');
    await ctx.unshallowCharacter(index);
    const fresh = context(), card = fresh.characters.find(c=>c.avatar===avatar);
    if (!card || card.shallow) throw Error('无法读取角色卡');
    // A separately selected character must not inherit the current chat's lorebook.
    return {characters:[card],characterId:0,loadWorldInfo:fresh.loadWorldInfo};
}
