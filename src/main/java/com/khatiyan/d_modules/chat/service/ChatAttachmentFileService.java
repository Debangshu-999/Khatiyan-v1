package com.khatiyan.d_modules.chat.service;

import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.khatiyan.c_shared.exception.NotFoundException;
import com.khatiyan.c_shared.upload.CloudinaryDownloadService;
import com.khatiyan.d_modules.chat.model.ChatAttachmentKind;
import com.khatiyan.d_modules.chat.model.ChatMessage;
import com.khatiyan.d_modules.chat.model.ChatMessageAttachment;
import com.khatiyan.d_modules.chat.repository.ChatMessageRepository;

import lombok.extern.slf4j.Slf4j;

/**
 * A chat file's bytes, for someone in that chat (user, 2026-11-29).
 *
 * <p>Cloudinary refuses PDF delivery on its public links for this account, so a
 * file is fetched here with a signed admin download and handed to the app. The
 * reader must be able to read the thread, the message must belong to it and
 * still stand, and the file must be one of ours: the public id is used, never
 * the stored URL, and only inside the chat folder.
 */
@Slf4j
@Service
public class ChatAttachmentFileService {

    private static final String CHAT_FOLDER = "khatiyan/chat/";

    private final ChatAccessService chatAccessService;
    private final ChatMessageRepository chatMessageRepository;
    private final CloudinaryDownloadService downloads;

    public ChatAttachmentFileService(
            ChatAccessService chatAccessService,
            ChatMessageRepository chatMessageRepository,
            CloudinaryDownloadService downloads) {
        this.chatAccessService = chatAccessService;
        this.chatMessageRepository = chatMessageRepository;
        this.downloads = downloads;
    }

    /** The file and what to call it. */
    public record ChatFile(byte[] bytes, String contentType, String fileName) {
    }

    @Transactional(readOnly = true)
    public ChatFile file(UUID actorUserId, UUID threadId, UUID messageId, UUID attachmentId) {
        chatAccessService.requireReadable(actorUserId, threadId);
        ChatMessage message = chatMessageRepository.findById(messageId)
                .filter(candidate -> candidate.getThreadId().equals(threadId))
                .filter(candidate -> !candidate.isDeleted())
                .orElseThrow(() -> new NotFoundException("Message", messageId.toString()));
        ChatMessageAttachment attachment = message.getAttachments().stream()
                .filter(candidate -> candidate.getId().equals(attachmentId))
                .filter(candidate -> candidate.getKind() == ChatAttachmentKind.FILE)
                .filter(candidate -> candidate.getPublicId() != null && candidate.getPublicId().startsWith(CHAT_FOLDER))
                .findFirst()
                .orElseThrow(() -> new NotFoundException("Attachment", attachmentId.toString()));

        byte[] bytes = downloads.downloadRaw(attachment.getPublicId());
        log.info("Chat file served threadId={} messageId={} attachmentId={} bytes={}",
                threadId, messageId, attachmentId, bytes.length);
        String type = attachment.getContentType() == null ? "application/octet-stream" : attachment.getContentType();
        String name = attachment.getFileName() == null ? "attachment" : attachment.getFileName();
        return new ChatFile(bytes, type, name);
    }
}
