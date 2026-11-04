// Deterministic current-turn admission only. This is not a semantic classifier,
// an archive eraser, or a persistent privacy mode for future turns.
function outsideQuotes(text) {
    let closing = null, escaped = false, result = '';
    for (const ch of text) {
        if (closing) {
            if (!escaped && ch === closing)
                closing = null;
            escaped = !escaped && ch === '\\';
            result += ' ';
        }
        else if (ch === '“' || ch === '‘' || ch === '"' || ch === '`') {
            closing = ch === '“' ? '”' : ch === '‘' ? '’' : ch;
            escaped = false;
            result += ' ';
        }
        else
            result += ch;
    }
    return result;
}
export function memoryAdmission(text) {
    // Inspect the raw text, including quoted/code fragments: a credential must
    // not become companion memory just because it appears inside an example.
    // Finite shape detection only, never a promise of general secret detection.
    const labelled = /(?:api[_ -]?key|access[_ -]?token|refresh[_ -]?token|authorization|cookie|password|密码|验证码|密钥|口令)\s*(?:[=:：]|是|为)\s*(?!什么|多少|哪里|如何|怎样|怎么|啥|是否)(?:["'`]?)[^\s，。；;!?？]{4,}/iu;
    const privateKey = /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/u;
    if (labelled.test(text) || privateKey.test(text))
        return {
            capture: 'deny-turn', reason: 'credential-shaped-content', scope: 'current-turn-only', archive: 'host-managed-not-disabled',
        };
    const clauses = outsideQuotes(String(text)).split(/[，,。！？!?；;\r\n]+/).map(x => x.trim()).filter(Boolean);
    for (const clause of clauses) {
        // File-editing instructions are not requests about conversational memory.
        if (/^(?:请)?(?:不要|别|不用)保存(?:这个|该|这份|此)?(?:文件|文档|图片|音频|视频|草稿)/u.test(clause))
            continue;
        const prefix = '(?:(?:请|麻烦你?|你|先|也|并且|而且|以后|接下来|从现在起)\\s*)*';
        const subject = '(?:(?:这条(?:消息)?|这段(?:话|内容|对话|聊天)?|这次(?:聊天|对话)?|本轮(?:对话)?|本次(?:对话)?|这些(?:内容|信息)?|这件事|刚才的话)\\s*)?';
        const direct = new RegExp('^' + prefix + subject + '(?:不要|不用|别)(?:再)?\\s*(?:(?:把|将)[^。\\r\\n]{1,60}?)?(?:记住|记下来|记录|保存|存储|留存|存下来|记入|存入)', 'u');
        const fullPrivacy = new RegExp('^' + prefix + subject + '(?:临时聊(?:天)?|不留(?:任何)?记录|不留痕(?:迹)?|无痕(?:聊天|模式))', 'u');
        const english = /^(?:please\s+)?(?:(?:from now on|this chat|this session)[,:]?\s+)?(?:do not|don't)\s+(?:save|store|remember|record)\b/i;
        if (!direct.test(clause) && !fullPrivacy.test(clause) && !english.test(clause))
            continue;
        return {
            capture: 'deny-turn',
            reason: fullPrivacy.test(clause) ? 'archive-privacy-unavailable' : 'explicit-no-save',
            scope: 'current-turn-only',
            archive: 'host-managed-not-disabled',
        };
    }
    return { capture: 'allow', scope: 'current-turn-only', archive: 'host-managed-not-disabled' };
}
export const MEMORY_ADMISSION_NOTICE = '本轮记忆准入状态：当前回合不提交给MemOS，不执行本轮记忆检索、采集或记忆修改。此限制仅作用于当前回合；原生DSH聊天归档和模型输入仍由原入口处理，尚未关闭，也未删除旧记录。不能声称完全无痕、全部记录已删除，或后续回合已进入隐私模式。';
export const MEMORY_ADMISSION_LATE_NOTICE = '本轮记忆准入状态：已阻止后续尚未开始的MemOS操作；此前已经开始的查询或写入未承诺撤销。此限制仅作用于当前回合；原生DSH聊天归档、模型输入和旧记录未清除，不能声称完整无痕或全部删除。';
